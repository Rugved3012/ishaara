"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { use, useCallback, useMemo, useRef, useState } from "react";
import { browser } from "react-dom";
import CameraStage from "@/components/CameraStage";
import HandSkeleton from "@/components/HandSkeleton";
import { GuessBars, TipList } from "@/components/ModelReadout";
import type { Hand } from "@/lib/features";
import { coach, type Tip } from "@/lib/feedback";
import { loadModel } from "@/lib/model";
import { activeHead } from "@/lib/personal";
import { mastered, nextReview, recordAttempt } from "@/lib/progress";
import { Recognizer, type Guess } from "@/lib/recognizer";
import type { SignInfo } from "@/lib/signs";
import { useProgress } from "@/lib/useProgress";

type Mode = "review" | "letters" | "numbers";
const MODES: { id: Mode; label: string }[] = [
  { id: "review", label: "Mixed review" },
  { id: "letters", label: "Letters" },
  { id: "numbers", label: "Numbers" },
];

const PASS_P = 0.6; // the target must be the top guess at 60% or more…
const HOLD_MS = 700; // …held for this long
const CELEBRATE_MS = 1300;

export default function Practice({ signs }: { signs: SignInfo[] }) {
  use(browser("Practice history and the personal model are stored in this browser."));
  const params = useSearchParams();
  const byId = useMemo(() => new Map(signs.map((s) => [s.id, s])), [signs]);
  const poolFor = useCallback(
    (m: Mode) => signs.filter((s) => m === "review" || (m === "letters" ? s.kind === "letter" : s.kind === "number")).map((s) => s.id),
    [signs],
  );

  const [mode, setMode] = useState<Mode>("review");
  const [target, setTarget] = useState<string>(() => {
    const asked = params.get("sign")?.toUpperCase();
    return asked && byId.has(asked) ? asked : nextReview(poolFor("review"));
  });
  const [phase, setPhase] = useState<"trying" | "passed">("trying");
  const [hold, setHold] = useState(0);
  const [top, setTop] = useState<Guess[]>([]);
  const [tips, setTips] = useState<Tip[]>([]);
  const [streak, setStreak] = useState(0);
  const [announce, setAnnounce] = useState("");
  const [modelState, setModelState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [personal, setPersonal] = useState(false);
  const progress = useProgress();

  const recRef = useRef<Recognizer | null>(null);
  const targetRef = useRef(target);
  const modeRef = useRef(mode);
  const st = useRef({ hold: 0, lastTs: 0, startedAt: 0, passedAt: 0, lastUi: 0, lastTip: 0 });

  const sign = byId.get(target)!;
  const name = `${sign.kind === "number" ? "number" : "letter"} ${sign.id}`;

  const goTo = useCallback((id: string) => {
    targetRef.current = id;
    st.current = { ...st.current, hold: 0, startedAt: performance.now(), passedAt: 0, lastTip: 0 };
    setTarget(id);
    setPhase("trying");
    setHold(0);
    setTips([]);
  }, []);

  const next = useCallback(() => {
    goTo(nextReview(poolFor(modeRef.current), targetRef.current));
  }, [goTo, poolFor]);

  const ensureModel = useCallback(() => {
    if (recRef.current || modelState === "loading") return;
    setModelState("loading");
    loadModel()
      .then((m) => {
        const head = activeHead(m);
        recRef.current = new Recognizer(m, head);
        st.current.startedAt = performance.now();
        setPersonal(Boolean(head));
        setModelState("ready");
      })
      .catch(() => setModelState("error"));
  }, [modelState]);

  const onFrame = useCallback(
    (hands: Hand[], aspect: number) => {
      const rec = recRef.current;
      if (!rec) return;
      const s = st.current;
      const now = performance.now();
      const dt = s.lastTs ? Math.min(now - s.lastTs, 100) : 0;
      s.lastTs = now;
      const reading = rec.push(hands, aspect);
      const id = targetRef.current;

      if (s.passedAt) {
        if (now - s.passedAt > CELEBRATE_MS) next();
        return;
      }

      const p = rec.prob(id);
      const isTop = reading.top[0]?.id === id;
      s.hold = isTop && p >= PASS_P ? s.hold + dt : Math.max(0, s.hold - dt * 1.5);

      if (s.hold >= HOLD_MS) {
        s.passedAt = now;
        recordAttempt(id, true, now - s.startedAt);
        setPhase("passed");
        setHold(1);
        setStreak((n) => n + 1);
        setTips([{ level: "good", text: "That's it.", severity: 0 }]);
        setAnnounce(`Correct: ${id}.`);
        return;
      }
      if (now - s.lastUi > 90) {
        s.lastUi = now;
        setHold(s.hold / HOLD_MS);
        setTop(reading.top);
      }
      if (now - s.lastTip > 300) {
        s.lastTip = now;
        setTips(coach(byId.get(id)!, hands, aspect));
      }
    },
    [byId, next],
  );

  const skip = () => {
    recordAttempt(targetRef.current, false);
    setStreak(0);
    next();
  };

  const changeMode = (m: Mode) => {
    modeRef.current = m;
    setMode(m);
    goTo(nextReview(poolFor(m)));
  };

  const known = mastered(progress);
  const passed = phase === "passed";

  return (
    <>
      <div className="mt-6 flex flex-wrap items-center gap-2" role="group" aria-label="What to practise">
        {MODES.map((m) => (
          <button
            key={m.id}
            onClick={() => changeMode(m.id)}
            aria-pressed={mode === m.id}
            className={`rounded-full border px-4 py-1.5 font-medium transition-colors ${
              mode === m.id ? "border-neel bg-neel text-paper" : "border-line bg-white text-slate hover:border-neel hover:text-neel"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div>
          <CameraStage onFrame={onFrame} startLabel="Turn on camera to practise" onStart={ensureModel}>
            <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2 rounded-full bg-paper/95 py-1 pl-1.5 pr-4 text-neel">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-haldi font-display text-2xl font-bold">{sign.id}</span>
              <span className="text-sm font-medium">Show {name}</span>
            </div>
            {passed && (
              <div className="pointer-events-none absolute inset-0 rounded-[28px] ring-[6px] ring-inset ring-leaf">
                <span className="absolute right-4 top-4 rounded-full bg-leaf px-4 py-1.5 font-display text-lg font-semibold text-white">Got it</span>
              </div>
            )}
            {modelState === "loading" && (
              <p className="absolute bottom-14 left-4 rounded-full bg-paper/95 px-4 py-1.5 text-sm text-neel">Loading the sign model…</p>
            )}
            {modelState === "error" && (
              <p className="absolute bottom-14 left-4 rounded-full bg-sindoor px-4 py-1.5 text-sm text-white" role="alert">
                The sign model didn&apos;t load. Check your connection and reload the page.
              </p>
            )}
            <div className="absolute inset-x-4 bottom-4">
              <HoldMeter value={hold} passed={passed} />
            </div>
          </CameraStage>
          <p className="sr-only" aria-live="polite">{announce}</p>
        </div>

        <aside className="flex flex-col gap-5 rounded-[28px] bg-mist p-5 sm:p-6" aria-label={`Target sign: ${name}`}>
          <div className="flex items-center gap-5">
            <div className="shrink-0 rounded-3xl bg-neel p-3">
              <HandSkeleton hands={sign.reference} tone="light" className="h-36 w-36 sm:h-40 sm:w-40" title={`Hand shape for ${name}`} />
            </div>
            <div className="min-w-0">
              <p className="text-slate">Show the sign for</p>
              <p className="font-display text-[5.5rem] font-extrabold leading-[0.9]">{sign.id}</p>
              <p className="mt-1 text-sm text-slate">{sign.hands === 2 ? "Both hands" : "One hand"}</p>
            </div>
          </div>

          <div className="min-h-[7.5rem]">
            {tips.length > 0 ? (
              <TipList tips={tips} />
            ) : (
              <p className="text-slate">Copy the drawing. Tips about your fingers appear here once the camera sees your hand.</p>
            )}
            {sign.overlap && !passed && (
              <p className="mt-2 text-sm text-slate">Your hands overlap in this sign. Keep both in the frame even if one is hidden.</p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button onClick={skip} className="rounded-full border border-neel px-5 py-2 font-medium text-neel hover:bg-white">
              Skip for now
            </button>
            <Link href={`/learn/${sign.id}`} className="rounded-full px-5 py-2 font-medium text-slate hover:bg-white hover:text-neel">
              How to sign {sign.id}
            </Link>
          </div>

          <div className="border-t border-line pt-5">
            <GuessBars top={top} target={sign.id} />
          </div>

          <dl className="mt-auto grid grid-cols-2 gap-3 border-t border-line pt-5 text-center">
            <div>
              <dt className="text-sm text-slate">In a row</dt>
              <dd className="text-3xl font-semibold">{streak}</dd>
            </div>
            <div>
              <dt className="text-sm text-slate">Signs you know</dt>
              <dd className="text-3xl font-semibold">
                {known}
                <span className="text-lg font-semibold text-slate">/{signs.length}</span>
              </dd>
            </div>
          </dl>
          {personal && (
            <p className="-mt-2 text-sm text-slate">
              Using your personal model. <Link href="/train" className="font-medium text-neel underline underline-offset-2">Change</Link>
            </p>
          )}
        </aside>
      </div>
    </>
  );
}

function HoldMeter({ value, passed }: { value: number; passed: boolean }) {
  const pct = Math.round(Math.min(1, value) * 100);
  return (
    <div className="flex items-center gap-3 rounded-full bg-paper/95 px-4 py-2">
      <span className="text-sm font-medium text-neel">{passed ? "Held" : "Hold"}</span>
      <div
        className="h-2.5 flex-1 overflow-hidden rounded-full bg-line"
        role="progressbar"
        aria-label="How long you have held the sign"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <div className={`h-full rounded-full ${passed ? "bg-leaf" : "bg-haldi"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

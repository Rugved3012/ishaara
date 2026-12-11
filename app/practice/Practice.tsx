"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { browser } from "react-dom";
import CameraStage from "@/components/CameraStage";
import HandSkeleton, { FingerLegend } from "@/components/HandSkeleton";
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

const PASS_P = 0.45; // the target must be the model's top guess, at 45% or more…
const HOLD_MS = 800; // …held for this long
const NEXT_IN_S = 5; // after a correct sign, count down this many seconds, then move on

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
  const [status, setStatus] = useState("Show your hand to the camera");
  const [left, setLeft] = useState(NEXT_IN_S);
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
  const deadline = useRef(0);

  const sign = byId.get(target)!;
  const name = `${sign.kind === "number" ? "number" : "letter"} ${sign.id}`;

  const goTo = useCallback((id: string) => {
    targetRef.current = id;
    st.current = { ...st.current, hold: 0, startedAt: performance.now(), passedAt: 0, lastTip: 0 };
    setTarget(id);
    setPhase("trying");
    setHold(0);
    setTips([]);
    setAnnounce("");
  }, []);

  const next = useCallback(() => {
    goTo(nextReview(poolFor(modeRef.current), targetRef.current));
  }, [goTo, poolFor]);

  // After a correct sign: count down, then move to the next one. Runs on a timer,
  // so it moves on even if you lower your hand.
  useEffect(() => {
    if (phase !== "passed") return;
    const t = setInterval(() => {
      const ms = deadline.current - performance.now();
      if (ms <= 0) {
        clearInterval(t);
        next();
      } else {
        setLeft(Math.ceil(ms / 1000));
      }
    }, 200);
    return () => clearInterval(t);
  }, [phase, next]);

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

      if (s.passedAt) return; // counting down to the next sign

      const p = rec.prob(id);
      const isTop = reading.top[0]?.id === id;
      s.hold = isTop && p >= PASS_P ? s.hold + dt : Math.max(0, s.hold - dt);

      if (s.hold >= HOLD_MS) {
        s.passedAt = now;
        deadline.current = now + NEXT_IN_S * 1000;
        recordAttempt(id, true, now - s.startedAt);
        setLeft(NEXT_IN_S);
        setPhase("passed");
        setHold(1);
        setTop(reading.top);
        setStreak((n) => n + 1);
        setAnnounce(`Correct: ${id}. Next sign in ${NEXT_IN_S} seconds.`);
        return;
      }
      if (now - s.lastUi > 90) {
        s.lastUi = now;
        setHold(s.hold / HOLD_MS);
        setTop(reading.top);
        const pct = Math.round(p * 100);
        setStatus(
          hands.length === 0
            ? "Show your hand to the camera"
            : isTop && p >= PASS_P
              ? "Hold it steady"
              : isTop
                ? `Almost: ${pct}% sure it's ${id}`
                : `Looks like ${reading.top[0]?.id ?? "nothing"} right now`,
        );
      }
      if (now - s.lastTip > 300) {
        s.lastTip = now;
        setTips(coach(byId.get(id)!, hands, aspect));
      }
    },
    [byId],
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
  // Pick out the finger the top tip is about, in the drawing and the legend.
  const focus = !passed ? (tips.find((t) => t.finger !== undefined)?.finger ?? null) : null;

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
            <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2.5 rounded-full bg-paper/95 py-1 pl-1.5 pr-4 text-neel shadow-sm">
              <span className="glyph flex h-9 min-w-9 items-center justify-center rounded-full bg-neel px-1.5 pt-0.5 text-xl text-paper">{sign.id}</span>
              <span className="text-sm font-medium">Show {name}</span>
            </div>
            {passed && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-[28px] ring-[6px] ring-inset ring-leaf">
                <span className="absolute right-4 top-4 rounded-full bg-leaf px-4 py-1.5 font-display text-lg font-semibold text-white">Correct</span>
                <Countdown left={left} />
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
              <HoldMeter value={hold} passed={passed} label={passed ? `Correct. Next sign in ${left} s` : status} />
            </div>
          </CameraStage>
          <p className="sr-only" aria-live="polite">{announce}</p>
        </div>

        <aside className="flex flex-col gap-5 rounded-[28px] border border-line bg-white p-5 sm:p-6" aria-label={`Target sign: ${name}`}>
          <div>
            <div className="flex items-center gap-5">
              <div className="plate shrink-0 rounded-2xl border border-line p-2">
                <HandSkeleton hands={sign.reference} focus={focus} className="h-36 w-36 sm:h-40 sm:w-40" title={`Hand shape for ${name}`} />
              </div>
              <div className="min-w-0">
                <p className="text-slate">Show the sign for</p>
                <p className="glyph mt-2 text-[5.5rem] text-neel">{sign.id}</p>
                <p className="mt-2 text-sm text-slate">{sign.hands === 2 ? "Both hands" : "One hand"}</p>
              </div>
            </div>
            <FingerLegend className="mt-3" focus={focus} />
          </div>

          <div className="min-h-[7.5rem]">
            {passed ? (
              <div className="rounded-2xl bg-leaf-soft p-4">
                <p className="font-display text-xl font-semibold text-leaf">Correct, that&apos;s {sign.id}.</p>
                <p className="mt-1 text-neel">Next sign in {left} {left === 1 ? "second" : "seconds"}.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button onClick={next} className="rounded-full bg-leaf px-5 py-2 font-medium text-white hover:bg-[#0c6648]">
                    Next sign now
                  </button>
                  <button onClick={() => goTo(sign.id)} className="rounded-full border border-leaf px-5 py-2 font-medium text-leaf hover:bg-white">
                    Practise {sign.id} again
                  </button>
                </div>
              </div>
            ) : tips.length > 0 ? (
              <TipList tips={tips} />
            ) : (
              <p className="text-slate">Copy the drawing. Tips about your fingers appear here once the camera sees your hand.</p>
            )}
            {sign.overlap && !passed && (
              <p className="mt-2 text-sm text-slate">Your hands overlap in this sign. Keep both in the frame even if one is hidden.</p>
            )}
          </div>

          {!passed && (
            <div className="flex flex-wrap gap-2">
              <button onClick={skip} className="rounded-full border border-neel px-5 py-2 font-medium text-neel hover:bg-white">
                Skip for now
              </button>
              <Link href={`/learn/${sign.id}`} className="rounded-full px-5 py-2 font-medium text-slate hover:bg-white hover:text-neel">
                How to sign {sign.id}
              </Link>
            </div>
          )}

          <div className="border-t border-line pt-5">
            <GuessBars top={top} target={sign.id} />
          </div>

          <dl className="mt-auto grid grid-cols-2 gap-3 border-t border-line pt-5 text-center">
            <div>
              <dt className="text-sm text-slate">In a row</dt>
              <dd className="font-display text-3xl font-semibold">{streak}</dd>
            </div>
            <div>
              <dt className="text-sm text-slate">Signs you know</dt>
              <dd className="font-display text-3xl font-semibold">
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

function Countdown({ left }: { left: number }) {
  const R = 44, C = 2 * Math.PI * R;
  return (
    <svg width="120" height="120" viewBox="0 0 120 120" aria-hidden="true" className="drop-shadow">
      <circle cx="60" cy="60" r={R + 8} fill="rgba(244,245,250,0.95)" />
      <circle cx="60" cy="60" r={R} fill="none" stroke="#dff2ea" strokeWidth="8" />
      <circle
        cx="60" cy="60" r={R} fill="none" stroke="#0f7a56" strokeWidth="8" strokeLinecap="round"
        strokeDasharray={C} transform="rotate(-90 60 60)" className="countdown-ring"
        style={{ animationDuration: `${NEXT_IN_S}s`, ["--ring" as string]: `${C}` }}
      />
      <text x="60" y="74" textAnchor="middle" fontSize="40" fontWeight="700" fill="#1c2566" className="font-display">
        {left}
      </text>
    </svg>
  );
}

function HoldMeter({ value, passed, label }: { value: number; passed: boolean; label: string }) {
  const pct = Math.round(Math.min(1, value) * 100);
  return (
    <div className="flex flex-col gap-1.5 rounded-2xl bg-paper/95 px-4 py-2">
      <span className="text-sm font-medium text-neel">{label}</span>
      <div
        className="h-2.5 w-full overflow-hidden rounded-full bg-line"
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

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

type Mode = "review" | "alphabet" | "numbers" | "words";
const MODES: { id: Mode; label: string }[] = [
  { id: "review", label: "Mixed review" },
  { id: "alphabet", label: "A to Z" },
  { id: "numbers", label: "1 to 9" },
  { id: "words", label: "Words and sentences" },
];

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const NUMBERS = "123456789";
const PHRASES: { group: string; items: string[] }[] = [
  { group: "Words", items: ["HELLO", "NAMASTE", "THANK YOU", "PLEASE", "SORRY", "YES", "NO", "WATER", "FOOD", "HELP", "FRIEND", "INDIA"] },
  { group: "Sentences", items: ["I LOVE YOU", "HOW ARE YOU", "MY NAME IS", "GOOD MORNING", "NICE TO MEET YOU", "I NEED HELP", "SEE YOU SOON", "WHAT IS YOUR NAME"] },
];
const ALL_PHRASES = PHRASES.flatMap((g) => g.items);

const PASS_P = 0.45; // the target must be the model's top guess, at 45% or more…
const HOLD_MS = 800; // …held for this long
const WAIT_S = 5; // after a correct sign, count down this many seconds, then move on
const WAIT_LETTER_S = 2; // inside a word, move to the next letter sooner so the word flows
const MAX_CUSTOM = 40;

/** A sequence to sign in order: A to Z, 1 to 9, or a word or sentence (spaces are skipped). */
type Run = { text: string; pos: number; skipped: number[]; preset: boolean };

const firstLetter = (text: string, from = 0) => {
  let p = from;
  while (p < text.length && text[p] === " ") p++;
  return p;
};
const lettersIn = (text: string) => text.replace(/ /g, "").length;
const cleanPhrase = (raw: string) => raw.toUpperCase().replace(/[^A-Z ]/g, "").replace(/\s+/g, " ").trim().slice(0, MAX_CUSTOM);
const waitFor = (m: Mode) => (m === "words" ? WAIT_LETTER_S : WAIT_S);

function speak(text: string) {
  if (typeof speechSynthesis === "undefined") return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.toLowerCase());
  const voices = speechSynthesis.getVoices();
  const voice = voices.find((v) => v.lang === "en-IN") ?? voices.find((v) => v.lang.startsWith("en"));
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? "en-IN";
  speechSynthesis.speak(u);
}

export default function Practice({ signs }: { signs: SignInfo[] }) {
  use(browser("Practice history and the personal model are stored in this browser."));
  const params = useSearchParams();
  const byId = useMemo(() => new Map(signs.map((s) => [s.id, s])), [signs]);
  const allIds = useMemo(() => signs.map((s) => s.id), [signs]);

  const [mode, setMode] = useState<Mode>("review");
  const [run, setRun] = useState<Run | null>(null);
  const [target, setTarget] = useState<string>(() => {
    const asked = params.get("sign")?.toUpperCase();
    return asked && byId.has(asked) ? asked : nextReview(allIds);
  });
  const [phase, setPhase] = useState<"trying" | "passed" | "complete">("trying");
  const [hold, setHold] = useState(0);
  const [status, setStatus] = useState("Show your hand to the camera");
  const [left, setLeft] = useState(WAIT_S);
  const [top, setTop] = useState<Guess[]>([]);
  const [tips, setTips] = useState<Tip[]>([]);
  const [streak, setStreak] = useState(0);
  const [announce, setAnnounce] = useState("");
  const [modelState, setModelState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [personal, setPersonal] = useState(false);
  const [readAloud, setReadAloud] = useState(true);
  const [custom, setCustom] = useState("");
  const [customError, setCustomError] = useState("");
  const progress = useProgress();

  const recRef = useRef<Recognizer | null>(null);
  const targetRef = useRef(target);
  const modeRef = useRef(mode);
  const runRef = useRef<Run | null>(null);
  const readAloudRef = useRef(readAloud);
  const st = useRef({ hold: 0, lastTs: 0, startedAt: 0, passedAt: 0, lastUi: 0, lastTip: 0 });
  const deadline = useRef(0);

  useEffect(() => {
    readAloudRef.current = readAloud;
  }, [readAloud]);

  const sign = byId.get(target)!;
  const name = `${sign.kind === "number" ? "number" : "letter"} ${sign.id}`;
  const unit = mode === "review" ? "sign" : mode === "numbers" ? "number" : "letter";

  const goTo = useCallback((id: string) => {
    targetRef.current = id;
    st.current = { ...st.current, hold: 0, startedAt: performance.now(), passedAt: 0, lastTip: 0 };
    setTarget(id);
    setPhase("trying");
    setHold(0);
    setTips([]);
    setAnnounce("");
  }, []);

  const putRun = useCallback((r: Run | null) => {
    runRef.current = r;
    setRun(r);
  }, []);

  const startRun = useCallback(
    (text: string, preset = true) => {
      const r = { text, pos: firstLetter(text), skipped: [], preset };
      putRun(r);
      goTo(text[r.pos]);
    },
    [goTo, putRun],
  );

  // Move on after a sign: the next letter of the run, or the next review sign.
  const advance = useCallback(() => {
    const r = runRef.current;
    if (modeRef.current === "review" || !r) {
      goTo(nextReview(allIds, targetRef.current));
      return;
    }
    const p = firstLetter(r.text, r.pos + 1);
    if (p >= r.text.length) {
      // Whole run signed.
      putRun({ ...r, pos: r.text.length });
      setPhase("complete");
      deadline.current = performance.now() + WAIT_S * 1000;
      setLeft(WAIT_S);
      if (modeRef.current === "words") {
        setAnnounce(`You spelled ${r.text}.`);
        if (readAloudRef.current) speak(r.text);
      } else {
        setAnnounce(modeRef.current === "numbers" ? "You signed 1 to 9." : "You signed A to Z.");
      }
      return;
    }
    putRun({ ...r, pos: p });
    goTo(r.text[p]);
  }, [allIds, goTo, putRun]);

  const nextPhrase = useCallback(() => {
    const r = runRef.current;
    const i = r ? ALL_PHRASES.indexOf(r.text) : -1;
    startRun(ALL_PHRASES[(i + 1) % ALL_PHRASES.length]);
  }, [startRun]);

  // After a correct sign, count down and move on. After a finished word, count down to the next word.
  // Runs on a timer, so it moves on even if you lower your hand.
  const autoNextPhrase = phase === "complete" && mode === "words" && Boolean(run?.preset);
  useEffect(() => {
    if (phase === "trying" || (phase === "complete" && !autoNextPhrase)) return;
    const t = setInterval(() => {
      const ms = deadline.current - performance.now();
      if (ms <= 0) {
        clearInterval(t);
        if (phase === "passed") advance();
        else nextPhrase();
      } else {
        setLeft(Math.ceil(ms / 1000));
      }
    }, 200);
    return () => clearInterval(t);
  }, [phase, autoNextPhrase, advance, nextPhrase]);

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
        const wait = waitFor(modeRef.current);
        s.passedAt = now;
        deadline.current = now + wait * 1000;
        recordAttempt(id, true, now - s.startedAt);
        setLeft(wait);
        setPhase("passed");
        setHold(1);
        setTop(reading.top);
        setStreak((n) => n + 1);
        setAnnounce(`Correct: ${id}.`);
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
    const r = runRef.current;
    if (r && modeRef.current !== "review") putRun({ ...r, skipped: [...r.skipped, r.pos] });
    advance();
  };

  const changeMode = (m: Mode) => {
    const was = modeRef.current;
    modeRef.current = m;
    setMode(m);
    if (m === "review") {
      putRun(null);
      goTo(nextReview(allIds));
    } else if (m === "alphabet") startRun(ALPHABET);
    else if (m === "numbers") startRun(NUMBERS);
    else startRun(was === "words" && run ? run.text : ALL_PHRASES[0], was === "words" && run ? run.preset : true);
  };

  const startCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const text = cleanPhrase(custom);
    if (!text) {
      setCustomError("Type a word or sentence using the letters A to Z.");
      return;
    }
    setCustomError("");
    setCustom(text);
    startRun(text, ALL_PHRASES.includes(text));
  };

  const known = mastered(progress);
  const passed = phase === "passed";
  const complete = phase === "complete";
  const busy = passed || complete;
  // Pick out the finger the top tip is about, in the drawing and the legend.
  const focus = !busy ? (tips.find((t) => t.finger !== undefined)?.finger ?? null) : null;
  const letterNo = run ? lettersIn(run.text.slice(0, Math.min(run.pos, run.text.length))) + 1 : 0;
  const total = run ? lettersIn(run.text) : 0;
  const doneLabel = mode === "words" ? `You spelled ${run?.text ?? ""}` : mode === "numbers" ? "You signed 1 to 9" : "You signed A to Z";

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

      {mode === "words" && (
        <div className="mt-5 space-y-3">
          {PHRASES.map((g) => (
            <div key={g.group} className="sm:grid sm:grid-cols-[6rem_minmax(0,1fr)] sm:items-start">
              <p className="text-sm text-slate sm:pt-1.5">{g.group}</p>
              {/* One scrolling row on phones, wrapped rows from sm up */}
              <div className="-mx-5 mt-1.5 flex gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:mt-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
                {g.items.map((w) => (
                  <button
                    key={w}
                    onClick={() => startRun(w)}
                    aria-pressed={run?.text === w}
                    className={`shrink-0 rounded-xl border px-3 py-1 font-display text-[0.95rem] font-semibold tracking-wide transition-colors ${
                      run?.text === w ? "border-neel bg-mist text-neel" : "border-line bg-white text-slate hover:border-neel hover:text-neel"
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <form onSubmit={startCustom} className="sm:grid sm:grid-cols-[6rem_minmax(0,1fr)] sm:items-center">
            <label htmlFor="own" className="text-sm text-slate">Your own</label>
            <div className="mt-1.5 flex gap-2 sm:mt-0">
              <input
                id="own"
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                maxLength={MAX_CUSTOM}
                placeholder="Type a name or a sentence"
                className="min-w-0 flex-1 rounded-xl border border-line bg-white px-3 py-1.5 uppercase tracking-wide placeholder:normal-case placeholder:tracking-normal sm:max-w-xs"
                aria-describedby={customError ? "own-error" : undefined}
              />
              <button type="submit" className="shrink-0 rounded-xl border border-neel px-4 py-1.5 font-medium text-neel hover:bg-mist">
                Spell this
              </button>
            </div>
            {customError && <p id="own-error" className="mt-1.5 text-sm text-sindoor sm:col-start-2" role="alert">{customError}</p>}
          </form>
        </div>
      )}

      {run && (
        <RunStrip run={run} complete={complete} passed={passed} big={mode === "words"} letterNo={letterNo} total={total} unit={unit}>
          {mode === "words" && (
            <label className="flex items-center gap-2 text-sm text-slate">
              <input type="checkbox" checked={readAloud} onChange={(e) => setReadAloud(e.target.checked)} className="h-4 w-4 accent-neel" />
              Read finished words aloud
            </label>
          )}
        </RunStrip>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div>
          <CameraStage onFrame={onFrame} startLabel="Turn on camera to practise" onStart={ensureModel}>
            <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2.5 rounded-full bg-paper/95 py-1 pl-1.5 pr-4 text-neel shadow-sm">
              <span className="glyph flex h-9 min-w-9 items-center justify-center rounded-full bg-neel px-1.5 pt-0.5 text-xl text-paper">{sign.id}</span>
              <span className="text-sm font-medium">
                Show {name}
                {run && !complete && <span className="text-slate"> ({letterNo} of {total})</span>}
              </span>
            </div>
            {passed && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-[28px] ring-[6px] ring-inset ring-leaf">
                <span className="absolute right-4 top-4 rounded-full bg-leaf px-4 py-1.5 font-display text-lg font-semibold text-white">Correct</span>
                <Countdown key={`p${target}${run?.pos}`} left={left} seconds={waitFor(mode)} />
              </div>
            )}
            {complete && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-4 rounded-[28px] bg-neel/45 p-6 text-center ring-[6px] ring-inset ring-leaf">
                <p className="rounded-2xl bg-paper/95 px-6 py-4 font-display text-3xl font-bold text-neel sm:text-4xl">{doneLabel}</p>
                {autoNextPhrase && <Countdown key="done" left={left} seconds={WAIT_S} />}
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
            {!complete && (
              <div className="absolute inset-x-4 bottom-4">
                <HoldMeter value={hold} passed={passed} label={passed ? `Correct. Next ${unit} in ${left} s` : status} />
              </div>
            )}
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
                <p className="text-slate">{complete ? "Last sign" : run ? `${unit === "number" ? "Number" : "Letter"} ${letterNo} of ${total}` : "Show the sign for"}</p>
                <p className="glyph mt-2 text-[5.5rem] text-neel">{sign.id}</p>
                <p className="mt-2 text-sm text-slate">{sign.hands === 2 ? "Both hands" : "One hand"}</p>
              </div>
            </div>
            <FingerLegend className="mt-3" focus={focus} />
          </div>

          <div className="min-h-[7.5rem]">
            {complete ? (
              <div className="rounded-2xl bg-leaf-soft p-4">
                <p className="font-display text-xl font-semibold text-leaf">{doneLabel}.</p>
                {autoNextPhrase && <p className="mt-1 text-neel">Next word in {left} {left === 1 ? "second" : "seconds"}.</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  {mode === "words" ? (
                    <>
                      <button onClick={nextPhrase} className="rounded-full bg-leaf px-5 py-2 font-medium text-white hover:bg-[#0c6648]">
                        Next word now
                      </button>
                      {run && (
                        <button onClick={() => startRun(run.text, run.preset)} className="rounded-full border border-leaf px-5 py-2 font-medium text-leaf hover:bg-white">
                          Spell it again
                        </button>
                      )}
                      {run && !readAloud && (
                        <button onClick={() => speak(run.text)} className="rounded-full px-4 py-2 font-medium text-leaf hover:bg-white">
                          Read it aloud
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <button onClick={() => startRun(mode === "numbers" ? NUMBERS : ALPHABET)} className="rounded-full bg-leaf px-5 py-2 font-medium text-white hover:bg-[#0c6648]">
                        Start again
                      </button>
                      <button onClick={() => changeMode("words")} className="rounded-full border border-leaf px-5 py-2 font-medium text-leaf hover:bg-white">
                        Try words
                      </button>
                    </>
                  )}
                </div>
              </div>
            ) : passed ? (
              <div className="rounded-2xl bg-leaf-soft p-4">
                <p className="font-display text-xl font-semibold text-leaf">Correct, that&apos;s {sign.id}.</p>
                <p className="mt-1 text-neel">Next {unit} in {left} {left === 1 ? "second" : "seconds"}.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button onClick={advance} className="rounded-full bg-leaf px-5 py-2 font-medium text-white hover:bg-[#0c6648]">
                    Next {unit} now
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
            {sign.overlap && !busy && (
              <p className="mt-2 text-sm text-slate">Your hands overlap in this sign. Keep both in the frame even if one is hidden.</p>
            )}
          </div>

          {!busy && (
            <div className="flex flex-wrap gap-2">
              <button onClick={skip} className="rounded-full border border-neel px-5 py-2 font-medium text-neel hover:bg-mist">
                {run ? `Skip this ${unit}` : "Skip for now"}
              </button>
              <Link href={`/learn/${sign.id}`} className="rounded-full px-5 py-2 font-medium text-slate hover:bg-mist hover:text-neel">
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
      {mode === "words" && (
        <p className="mt-4 max-w-[46rem] text-sm text-slate">
          This practises fingerspelling: each word spelled letter by letter. ISL also has signs for whole words and
          phrases, like &ldquo;thank you&rdquo;, which Ishaara doesn&apos;t teach yet.
        </p>
      )}
    </>
  );
}

/** The word, sentence or sequence being signed. Letters fill in as you sign them. */
function RunStrip({
  run, complete, passed, big, letterNo, total, unit, children,
}: { run: Run; complete: boolean; passed: boolean; big: boolean; letterNo: number; total: number; unit: string; children?: React.ReactNode }) {
  const skipped = run.skipped.length;
  const done = complete ? total - skipped : letterNo - 1 - skipped + (passed ? 1 : 0);
  return (
    <section className="mt-6 rounded-[24px] border border-line bg-white px-5 py-4 sm:px-6" aria-label={`${run.text}: ${done} of ${total} signed`}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
        <p className="text-sm text-slate">
          {complete && !skipped ? `All ${total} ${unit}s signed` : `${done} of ${total} ${unit}s signed`}
          {skipped > 0 && `, ${skipped} skipped`}
        </p>
        {children}
      </div>
      {big ? (
        // Words wrap as whole words, never mid-word.
        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 sm:gap-x-7" aria-hidden="true">
          {words(run.text).map(({ word, start }) => (
            <span key={start} className="flex gap-1.5 sm:gap-2">
              {word.split("").map((ch, j) => (
                <Tile key={start + j} ch={ch} state={tileState(run, start + j, complete, passed)} big />
              ))}
            </span>
          ))}
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-9 gap-1 sm:grid-cols-13 sm:gap-1.5 lg:grid-cols-26" aria-hidden="true">
          {run.text.split("").map((ch, k) => (
            <Tile key={k} ch={ch} state={tileState(run, k, complete, passed)} />
          ))}
        </div>
      )}
    </section>
  );
}

type TileState = "done" | "current" | "todo" | "skipped" | "complete" | "complete-skipped";

function tileState(run: Run, k: number, complete: boolean, passed: boolean): TileState {
  const skipped = run.skipped.includes(k);
  if (complete) return skipped ? "complete-skipped" : "complete";
  if (skipped) return "skipped";
  if (k < run.pos || (passed && k === run.pos)) return "done";
  return k === run.pos ? "current" : "todo";
}

const TILE: Record<TileState, string> = {
  done: "border-neel bg-neel text-paper",
  current: "border-neel bg-white text-neel shadow-[0_8px_18px_-10px_rgba(28,37,102,0.6)] ring-4 ring-haldi/40",
  todo: "border-line bg-white text-neel/25",
  skipped: "border-dashed border-slate/40 bg-mist text-slate/60",
  complete: "border-leaf bg-leaf text-white",
  "complete-skipped": "border-dashed border-leaf/60 bg-leaf-soft text-leaf/60",
};

function Tile({ ch, state, big = false }: { ch: string; state: TileState; big?: boolean }) {
  return (
    <span
      className={`glyph grid place-items-center rounded-xl border-2 pt-1 transition-colors duration-300 ${TILE[state]} ${
        big ? "h-12 w-10 text-[1.9rem] sm:h-[4.5rem] sm:w-16 sm:text-5xl" : "aspect-[6/7] w-full text-lg sm:text-xl"
      }`}
    >
      {ch}
    </span>
  );
}

const words = (text: string) => {
  const out: { word: string; start: number }[] = [];
  text.replace(/[^ ]+/g, (word, start: number) => {
    out.push({ word, start });
    return word;
  });
  return out;
};

function Countdown({ left, seconds }: { left: number; seconds: number }) {
  const R = 44, C = 2 * Math.PI * R;
  return (
    <svg width="120" height="120" viewBox="0 0 120 120" aria-hidden="true" className="drop-shadow">
      <circle cx="60" cy="60" r={R + 8} fill="rgba(244,245,250,0.95)" />
      <circle cx="60" cy="60" r={R} fill="none" stroke="#dff2ea" strokeWidth="8" />
      <circle
        cx="60" cy="60" r={R} fill="none" stroke="#0f7a56" strokeWidth="8" strokeLinecap="round"
        strokeDasharray={C} transform="rotate(-90 60 60)" className="countdown-ring"
        style={{ animationDuration: `${seconds}s`, ["--ring" as string]: `${C}` }}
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

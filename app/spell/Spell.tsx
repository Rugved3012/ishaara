"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CameraStage from "@/components/CameraStage";
import { GuessBars } from "@/components/ModelReadout";
import type { Hand } from "@/lib/features";
import { loadModel, type Model } from "@/lib/model";
import { activeHead } from "@/lib/personal";
import { Recognizer, type Guess } from "@/lib/recognizer";
import { suggest, type Slot } from "@/lib/spellDecoder";

const COMMIT_P = 0.7; // a letter is typed when it's the top guess at 70% or more…
const COMMIT_MS = 650; // …for this long
const RELEASE_MS = 250; // hands out of view this long lets you type the same letter again

type Live = { cand: string | null; progress: number; top: Guess[] };

export default function Spell() {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [lettersOnly, setLettersOnly] = useState(true);
  const [live, setLive] = useState<Live>({ cand: null, progress: 0, top: [] });
  const [modelState, setModelState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [speaking, setSpeaking] = useState(false);
  const [copied, setCopied] = useState(false);

  const recRef = useRef<Recognizer | null>(null);
  const modelRef = useRef<Model | null>(null);
  const lettersOnlyRef = useRef(lettersOnly);
  const st = useRef({ lastTs: 0, cand: null as string | null, candMs: 0, locked: null as string | null, absentMs: 0, lastUi: 0 });

  const text = slots.map((s) => s.c).join("");
  const currentWord = useMemo(() => {
    const start = slots.map((s) => s.c).lastIndexOf(" ") + 1;
    return slots.slice(start);
  }, [slots]);
  const suggestions = useMemo(() => suggest(currentWord), [currentWord]);

  const ensureModel = useCallback(() => {
    if (recRef.current || modelState === "loading") return;
    setModelState("loading");
    loadModel()
      .then((m) => {
        modelRef.current = m;
        recRef.current = new Recognizer(m, activeHead(m));
        setModelState("ready");
      })
      .catch(() => setModelState("error"));
  }, [modelState]);

  const commit = useCallback((c: string, alts: Guess[]) => {
    setSlots((prev) => [...prev, { c, alts }]);
  }, []);

  const onFrame = useCallback(
    (hands: Hand[], aspect: number) => {
      const rec = recRef.current, model = modelRef.current;
      if (!rec || !model) return;
      const s = st.current;
      const now = performance.now();
      const dt = s.lastTs ? Math.min(now - s.lastTs, 100) : 0;
      s.lastTs = now;
      const reading = rec.push(hands, aspect);

      let top: Guess[] = [];
      if (reading.probs) {
        const only = lettersOnlyRef.current;
        let sum = 0;
        const allowed: Guess[] = [];
        reading.probs.forEach((p, i) => {
          const id = model.classes[i];
          if (only && !/[A-Z]/.test(id)) return;
          allowed.push({ id, p });
          sum += p;
        });
        top = allowed.map((g) => ({ id: g.id, p: g.p / sum })).sort((a, b) => b.p - a.p).slice(0, 3);
      }

      if (hands.length === 0) {
        s.absentMs += dt;
        if (s.absentMs >= RELEASE_MS) s.locked = null;
        s.cand = null;
        s.candMs = 0;
      } else {
        s.absentMs = 0;
        const best = top[0];
        if (best && best.p >= COMMIT_P && best.id !== s.locked) {
          if (best.id === s.cand) s.candMs += dt;
          else {
            s.cand = best.id;
            s.candMs = 0;
          }
          if (s.candMs >= COMMIT_MS) {
            commit(best.id, top);
            s.locked = best.id;
            s.cand = null;
            s.candMs = 0;
          }
        } else {
          s.candMs = Math.max(0, s.candMs - dt * 2);
          if (s.candMs === 0) s.cand = null;
        }
      }

      if (now - s.lastUi > 80) {
        s.lastUi = now;
        setLive({ cand: s.cand ?? s.locked, progress: s.cand ? s.candMs / COMMIT_MS : s.locked ? 1 : 0, top });
      }
    },
    [commit],
  );

  // These keep the current letter locked: if your hand is still up when you press a button, the letter you're
  // holding isn't typed again. Lower your hand for a moment to type it again.
  const addSpace = useCallback(() => {
    setSlots((prev) => (prev.length === 0 || prev[prev.length - 1].c === " " ? prev : [...prev, { c: " ", alts: [] }]));
  }, []);
  const removeLast = useCallback(() => {
    setSlots((prev) => prev.slice(0, -1));
  }, []);
  const clearAll = () => setSlots([]);
  const pickSuggestion = (w: string) => {
    setSlots((prev) => {
      const start = prev.map((s) => s.c).lastIndexOf(" ") + 1;
      const word = w.split("").map((c) => ({ c, alts: [{ id: c, p: 1 }] }));
      return [...prev.slice(0, start), ...word, { c: " ", alts: [] }];
    });
  };

  const speak = () => {
    const say = text.trim();
    if (!say || typeof speechSynthesis === "undefined") return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(say.toLowerCase());
    const voice = speechSynthesis.getVoices().find((v) => v.lang === "en-IN") ?? speechSynthesis.getVoices().find((v) => v.lang.startsWith("en"));
    if (voice) u.voice = voice;
    u.lang = voice?.lang ?? "en-IN";
    u.rate = 0.9;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    speechSynthesis.speak(u);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text.trim());
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  // Keyboard: Space and Backspace work when you're not typing in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, button, a, [contenteditable]")) return;
      if (e.key === " ") {
        e.preventDefault();
        addSpace();
      } else if (e.key === "Backspace") {
        e.preventDefault();
        removeLast();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [addSpace, removeLast]);

  const ring = Math.min(1, live.progress);
  const R = 34, C = 2 * Math.PI * R;

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <div>
        <CameraStage onFrame={onFrame} onStart={ensureModel} startLabel="Turn on camera to spell">
          <div className="pointer-events-none absolute bottom-4 left-4 flex items-center gap-3 rounded-full bg-paper/95 py-1.5 pl-1.5 pr-5 text-neel">
            <svg width="76" height="76" viewBox="0 0 80 80" aria-hidden="true">
              <circle cx="40" cy="40" r={R} fill="#fff" stroke="#d5d9e8" strokeWidth="6" />
              <circle
                cx="40" cy="40" r={R} fill="none" stroke={ring >= 1 ? "#0f7a56" : "#f2b300"} strokeWidth="6" strokeLinecap="round"
                strokeDasharray={C} strokeDashoffset={C * (1 - ring)} transform="rotate(-90 40 40)"
              />
              <text x="40" y="52" textAnchor="middle" className="font-display" fontSize="34" fontWeight="700" fill="#1c2566">
                {live.cand ?? ""}
              </text>
            </svg>
            <span className="max-w-[11rem] text-sm leading-snug">
              {live.cand ? (ring >= 1 ? "Typed. Change sign or lower your hand." : "Hold to type") : "Sign a letter"}
            </span>
          </div>
          {modelState === "loading" && (
            <p className="absolute left-4 top-4 rounded-full bg-paper/95 px-4 py-1.5 text-sm text-neel">Loading the sign model…</p>
          )}
          {modelState === "error" && (
            <p className="absolute left-4 top-4 rounded-full bg-sindoor px-4 py-1.5 text-sm text-white" role="alert">
              The sign model didn&apos;t load. Check your connection and reload the page.
            </p>
          )}
        </CameraStage>
        <label className="mt-3 inline-flex items-center gap-2 text-slate">
          <input
            type="checkbox"
            className="h-4 w-4 accent-neel"
            checked={lettersOnly}
            onChange={(e) => {
              lettersOnlyRef.current = e.target.checked;
              setLettersOnly(e.target.checked);
            }}
          />
          Letters only (numbers 1 to 9 look like some letters, so they&apos;re off by default)
        </label>
      </div>

      <section className="flex flex-col gap-5 rounded-[28px] bg-mist p-5 sm:p-6" aria-label="What you've spelled">
        <div className="min-h-[9rem] rounded-3xl bg-white p-5">
          <p
            className="break-words font-display text-4xl font-bold leading-tight tracking-wide text-neel"
            aria-live="polite"
            aria-label={text.trim() ? `You spelled: ${text}` : "Nothing spelled yet"}
          >
            {text || <span className="text-xl font-medium tracking-normal text-slate">Letters you sign appear here.</span>}
            <span className="ml-0.5 inline-block h-9 w-[3px] translate-y-1 animate-pulse bg-haldi" aria-hidden="true" />
          </p>
        </div>

        <div className="min-h-[2.75rem]">
          {suggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm text-slate">Did you mean</span>
              {suggestions.map((w) => (
                <button key={w} onClick={() => pickSuggestion(w)} className="rounded-full border border-neel bg-white px-4 py-1.5 font-display text-lg font-semibold tracking-wide hover:bg-haldi-soft">
                  {w}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={addSpace} className="rounded-full bg-neel px-5 py-2 font-medium text-paper hover:bg-neel-soft">Add space</button>
          <button onClick={removeLast} disabled={!slots.length} className="rounded-full border border-neel px-5 py-2 font-medium text-neel hover:bg-white disabled:opacity-40">Delete letter</button>
          <button onClick={speak} disabled={!text.trim()} className="rounded-full border border-neel px-5 py-2 font-medium text-neel hover:bg-white disabled:opacity-40">
            {speaking ? "Reading…" : "Read aloud"}
          </button>
          <button onClick={copy} disabled={!text.trim()} className="rounded-full px-5 py-2 font-medium text-slate hover:bg-white hover:text-neel disabled:opacity-40">
            {copied ? "Copied" : "Copy text"}
          </button>
          <button onClick={clearAll} disabled={!slots.length} className="rounded-full px-5 py-2 font-medium text-slate hover:bg-white hover:text-neel disabled:opacity-40">Clear</button>
        </div>

        <div className="border-t border-line pt-5">
          <GuessBars top={live.top} target={live.cand ?? undefined} />
        </div>

        <ul className="mt-auto space-y-1 border-t border-line pt-5 text-sm text-slate">
          <li>For a double letter, like the LL in HELLO, lower your hand for a moment between them.</li>
          <li>On a keyboard, press Space to add a space and Backspace to delete.</li>
        </ul>
      </section>
    </div>
  );
}

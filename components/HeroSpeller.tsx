"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import HandSkeleton, { FingerLegend, fitFrame } from "./HandSkeleton";
import type { Hand } from "@/lib/features";

type Pose = { id: string; hands: Hand[] };

const HOLD_MS = 1100;
const MOVE_MS = 650;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const MOTION = "(prefers-reduced-motion: reduce)";
function subscribeMotion(cb: () => void) {
  const mq = window.matchMedia(MOTION);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function mix(a: Hand[], b: Hand[], t: number): Hand[] {
  // Same hand count: move every landmark. Different counts: the extra hand grows out of the nearest one.
  const n = Math.max(a.length, b.length);
  const out: Hand[] = [];
  for (let k = 0; k < n; k++) {
    const ha = a[k] ?? a[a.length - 1];
    const hb = b[k] ?? b[b.length - 1];
    out.push(ha.map((p, i) => [lerp(p[0], hb[i][0], t), lerp(p[1], hb[i][1], t), lerp(p[2], hb[i][2], t)] as [number, number, number]));
  }
  return out;
}

/** The hero: a hand that fingerspells I-S-H-A-A-R-A in ISL, using reference poses from the training data. */
export default function HeroSpeller({ word, poses }: { word: string; poses: Record<string, Hand[]> }) {
  const seq: Pose[] = word.split("").map((id) => ({ id, hands: poses[id] }));
  const [state, setState] = useState({ i: 0, t: 1 });
  const reduced = useSyncExternalStore(subscribeMotion, () => window.matchMedia(MOTION).matches, () => false);
  const raf = useRef(0);

  useEffect(() => {
    if (reduced) return;
    let i = 0;
    let phaseStart = performance.now();
    let moving = false;
    const tick = (now: number) => {
      raf.current = requestAnimationFrame(tick);
      const el = now - phaseStart;
      if (!moving && el > HOLD_MS) {
        moving = true;
        phaseStart = now;
        i = (i + 1) % seq.length;
        setState({ i, t: 0 });
        return;
      }
      if (moving) {
        const t = Math.min(el / MOVE_MS, 1);
        setState({ i, t });
        if (t >= 1) {
          moving = false;
          phaseStart = now;
        }
      }
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [reduced, seq.length]);

  const cur = seq[state.i];
  const prev = seq[(state.i - 1 + seq.length) % seq.length];
  const t = ease(state.t);
  const hands = state.t >= 1 ? cur.hands : mix(prev.hands, cur.hands, t);
  const fa = fitFrame(prev.hands, 0.22), fb = fitFrame(cur.hands, 0.22);
  const frame = state.t >= 1 ? fb : { cx: lerp(fa.cx, fb.cx, t), cy: lerp(fa.cy, fb.cy, t), size: lerp(fa.size, fb.size, t) };

  return (
    <figure className="plate lift relative flex h-full flex-col rounded-[32px] border border-line p-6 sm:p-8">
      <div className="relative mx-auto aspect-square w-full max-w-[400px]">
        <HandSkeleton hands={hands} frame={frame} strokeScale={1.1} title={`Hand fingerspelling ${cur.id}`} />
      </div>
      <div className="mt-3 flex items-end justify-center gap-2.5 sm:gap-3.5" aria-hidden="true">
        {seq.map((p, k) => (
          <span
            key={k}
            className={`glyph text-[2rem] transition-colors duration-300 sm:text-[2.5rem] ${
              k === state.i ? "text-neel" : k < state.i ? "text-neel/40" : "text-neel/15"
            }`}
          >
            {p.id}
          </span>
        ))}
      </div>
      <figcaption className="mt-6 flex flex-col items-center gap-3 border-t border-line pt-4 text-center text-sm text-slate">
        <FingerLegend className="justify-center" />
        <span>&ldquo;Ishaara&rdquo; fingerspelled in ISL. Each pose is a real hand from our training data.</span>
      </figcaption>
    </figure>
  );
}

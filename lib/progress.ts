// Practice history, kept only in this browser (localStorage).
// Spaced repetition with Leitner boxes: a sign moves up a box when you get it,
// back to box 0 when you miss it, and low boxes come round more often.

import { SIGN_IDS } from "./signs";

export type SignStat = { tries: number; passes: number; box: number; last: number; bestMs?: number };
export type Progress = Record<string, SignStat>;

const KEY = "ishaara.progress.v1";
const BOX_WAIT_MS = [0, 60_000, 5 * 60_000, 30 * 60_000, 24 * 3_600_000];

export function readProgress(): Progress {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}") as Progress;
  } catch {
    return {};
  }
}

function write(p: Progress) {
  localStorage.setItem(KEY, JSON.stringify(p));
  window.dispatchEvent(new Event("ishaara-progress"));
}

export function recordAttempt(id: string, passed: boolean, ms?: number) {
  const p = readProgress();
  const s = p[id] ?? { tries: 0, passes: 0, box: 0, last: 0 };
  s.tries += 1;
  if (passed) {
    s.passes += 1;
    s.box = Math.min(s.box + 1, BOX_WAIT_MS.length - 1);
    if (ms && (!s.bestMs || ms < s.bestMs)) s.bestMs = Math.round(ms);
  } else {
    s.box = 0;
  }
  s.last = Date.now();
  p[id] = s;
  write(p);
}

export function resetProgress() {
  write({});
}

/** Pick the next sign to review: due signs in low boxes first, then unseen ones. */
export function nextReview(pool: string[] = SIGN_IDS, exclude?: string): string {
  const p = readProgress();
  const now = Date.now();
  const scored = pool
    .filter((id) => id !== exclude)
    .map((id, order) => {
      const s = p[id];
      if (!s) return { id, score: 1000 + order }; // unseen: in order, after due reviews
      const due = now - s.last >= BOX_WAIT_MS[s.box];
      return { id, score: (due ? 0 : 2000) + s.box * 100 + (s.last % 97) };
    })
    .sort((a, b) => a.score - b.score);
  return scored[0]?.id ?? pool[0];
}

export function mastered(p: Progress) {
  return Object.values(p).filter((s) => s.box >= 3).length;
}

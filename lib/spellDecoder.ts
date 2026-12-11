import type { Guess } from "./recognizer";
import { WORDS } from "./words";

export type Slot = { c: string; alts: Guess[] };

/**
 * Word suggestions that account for the model's doubt. Each typed letter keeps the
 * model's top guesses, so a word can be suggested even if one letter was misread
 * (M for N, say). Score = how likely the model found each letter + how common the
 * word is - a small cost for every letter you haven't signed yet.
 */
export function suggest(slots: Slot[], k = 3): string[] {
  const n = slots.length;
  if (n === 0 || slots.some((s) => !/^[A-Z]$/.test(s.c))) return [];
  const typed = slots.map((s) => s.c).join("");
  const scored: { w: string; score: number }[] = [];
  WORDS.forEach((w, rank) => {
    if (w.length < n || w === typed) return;
    let ll = 0;
    for (let i = 0; i < n; i++) {
      const p = slots[i].alts.find((a) => a.id === w[i])?.p ?? 0;
      if (p < 0.01) return; // the model never considered this letter here
      ll += Math.log(p);
    }
    const prior = -0.6 * Math.log(rank + 20);
    const unsigned = -0.45 * (w.length - n);
    scored.push({ w, score: ll + prior + unsigned });
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((s) => s.w);
}

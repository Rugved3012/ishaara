import type { Hand } from "./features";

export type CurlStats = { mean: number[]; std: number[] } | null;
export type SignInfo = {
  id: string;
  kind: "letter" | "number";
  hands: 1 | 2;
  twoHandRate: number;
  overlap: boolean;
  reference: Hand[];
  curls: [CurlStats, CurlStats];
  description: { hand: string; text: string }[];
  samples: number;
};

export const SIGN_IDS = [
  ..."123456789".split(""),
  ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""),
];

let cached: Promise<SignInfo[]> | null = null;

export function loadSigns(): Promise<SignInfo[]> {
  if (!cached) {
    cached = fetch("/model/signs.json")
      .then((r) => {
        if (!r.ok) throw new Error(`Sign data download failed (${r.status})`);
        return r.json() as Promise<{ signs: SignInfo[] }>;
      })
      .then((d) => d.signs);
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}

export function signLabel(id: string) {
  return /\d/.test(id) ? `Number ${id}` : `Letter ${id}`;
}

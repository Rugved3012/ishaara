// "Train on your hand": fine-tunes the model's output layer on samples of your own signing.
// Samples and the personalised layer are stored only in this browser.

import { hidden, softmax, denseForward, type Layer, type Model } from "./model";

export type Sample = { id: string; f: number[] };
export type StoredHead = { w: string; b: string; trainedAt: number; samples: number; signs: string[]; before: number; after: number };
export type EpochStat = { epoch: number; loss: number; trainAcc: number; valAcc: number | null };

const SAMPLES_KEY = "ishaara.samples.v1";
const HEAD_KEY = "ishaara.head.v1";
const USE_KEY = "ishaara.usePersonal.v1";
export const MAX_PER_SIGN = 40;

const enc = (a: Float32Array) => {
  let s = "";
  const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
};
const dec = (b64: string) => {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Float32Array(bytes.buffer);
};

export function readSamples(): Sample[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(SAMPLES_KEY) || "[]") as Sample[];
  } catch {
    return [];
  }
}

export function saveSamples(s: Sample[]) {
  localStorage.setItem(SAMPLES_KEY, JSON.stringify(s));
}

export function addSample(id: string, f: Float32Array): Sample[] {
  const all = readSamples();
  const mine = all.filter((s) => s.id === id);
  if (mine.length >= MAX_PER_SIGN) all.splice(all.indexOf(mine[0]), 1);
  all.push({ id, f: Array.from(f, (v) => Math.round(v * 10000) / 10000) });
  saveSamples(all);
  return all;
}

/** Add a batch of samples for one sign in a single write, keeping the newest MAX_PER_SIGN. */
export function addSamples(id: string, fs: Float32Array[]): Sample[] {
  const round = (f: Float32Array) => Array.from(f, (v) => Math.round(v * 10000) / 10000);
  const others = readSamples().filter((s) => s.id !== id);
  const mine = [...readSamples().filter((s) => s.id === id), ...fs.map((f) => ({ id, f: round(f) }))].slice(-MAX_PER_SIGN);
  const all = [...others, ...mine];
  saveSamples(all);
  return all;
}

export function removeSamplesFor(id: string): Sample[] {
  const all = readSamples().filter((s) => s.id !== id);
  saveSamples(all);
  return all;
}

export function readHead(model: Model): (Layer & { meta: StoredHead }) | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = localStorage.getItem(HEAD_KEY);
    if (!raw) return undefined;
    const h = JSON.parse(raw) as StoredHead;
    const last = model.layers[model.layers.length - 1];
    const w = dec(h.w), b = dec(h.b);
    if (w.length !== last.w.length || b.length !== last.b.length) return undefined;
    return { in: last.in, out: last.out, w, b, meta: h };
  } catch {
    return undefined;
  }
}

export function isPersonalEnabled(): boolean {
  if (typeof window === "undefined") return true;
  return localStorage.getItem(USE_KEY) !== "off";
}

export function setPersonalEnabled(on: boolean) {
  localStorage.setItem(USE_KEY, on ? "on" : "off");
}

export function clearPersonal() {
  localStorage.removeItem(HEAD_KEY);
  localStorage.removeItem(SAMPLES_KEY);
}

/** Load the head only if the user has one and hasn't switched it off. */
export function activeHead(model: Model): Layer | undefined {
  return isPersonalEnabled() ? readHead(model) : undefined;
}

function accuracy(layer: Layer, H: Float32Array[], Y: number[]) {
  if (H.length === 0) return null;
  let ok = 0;
  H.forEach((h, n) => {
    const z = denseForward(layer, h);
    let best = 0;
    for (let j = 1; j < z.length; j++) if (z[j] > z[best]) best = j;
    if (best === Y[n]) ok++;
  });
  return ok / H.length;
}

/**
 * Fine-tune the last layer with Adam. Your samples count fully; a few reference
 * samples of every sign (anchors) keep the model from forgetting signs you didn't record.
 */
export async function fineTune(
  model: Model,
  samples: Sample[],
  anchors: Record<string, number[][]>,
  onEpoch: (s: EpochStat) => void,
  epochs = 80,
): Promise<{ head: Layer; before: number; after: number; meta: StoredHead }> {
  const base = model.layers[model.layers.length - 1];
  const C = base.out, D = base.in;
  const idx = (id: string) => model.classes.indexOf(id);

  // Shuffle and hold back 20% of your samples to check the result honestly.
  const shuffled = [...samples].sort(() => Math.random() - 0.5);
  const nVal = samples.length >= 10 ? Math.round(samples.length * 0.2) : 0;
  const val = shuffled.slice(0, nVal), train = shuffled.slice(nVal);

  const Htr: Float32Array[] = [], Ytr: number[] = [], Wtr: number[] = [];
  for (const s of train) { Htr.push(hidden(model, Float32Array.from(s.f))); Ytr.push(idx(s.id)); Wtr.push(1); }
  for (const [id, list] of Object.entries(anchors)) {
    for (const f of list) { Htr.push(hidden(model, Float32Array.from(f))); Ytr.push(idx(id)); Wtr.push(0.35); }
  }
  const Hval = val.map((s) => hidden(model, Float32Array.from(s.f)));
  const Yval = val.map((s) => idx(s.id));
  const Hmine = [...train, ...val].map((s) => hidden(model, Float32Array.from(s.f)));
  const Ymine = [...train, ...val].map((s) => idx(s.id));

  const W = Float32Array.from(base.w), B = Float32Array.from(base.b);
  const W0 = base.w;
  const mW = new Float32Array(W.length), vW = new Float32Array(W.length);
  const mB = new Float32Array(C), vB = new Float32Array(C);
  const lr = 0.01, b1 = 0.9, b2 = 0.999, eps = 1e-8, lambda = 2e-3;
  const head: Layer = { in: D, out: C, w: W, b: B };
  const before = accuracy(base, Hval.length ? Hval : Hmine, Hval.length ? Yval : Ymine) ?? 0;
  const totalW = Wtr.reduce((a, b) => a + b, 0);

  let lastYield = performance.now();
  for (let e = 1; e <= epochs; e++) {
    const gW = new Float32Array(W.length), gB = new Float32Array(C);
    let loss = 0;
    for (let n = 0; n < Htr.length; n++) {
      const h = Htr[n], y = Ytr[n], wt = Wtr[n] / totalW;
      const p = softmax(denseForward(head, h));
      loss -= wt * Math.log(Math.max(p[y], 1e-9));
      for (let j = 0; j < C; j++) {
        const g = wt * (p[j] - (j === y ? 1 : 0));
        if (g === 0) continue;
        gB[j] += g;
        for (let i = 0; i < D; i++) if (h[i] !== 0) gW[i * C + j] += g * h[i];
      }
    }
    for (let k = 0; k < W.length; k++) {
      const d = W[k] - W0[k];
      loss += lambda * d * d;
      gW[k] += 2 * lambda * d;
    }
    const t1 = 1 - Math.pow(b1, e), t2 = 1 - Math.pow(b2, e);
    for (let k = 0; k < W.length; k++) {
      mW[k] = b1 * mW[k] + (1 - b1) * gW[k];
      vW[k] = b2 * vW[k] + (1 - b2) * gW[k] * gW[k];
      W[k] -= (lr * (mW[k] / t1)) / (Math.sqrt(vW[k] / t2) + eps);
    }
    for (let j = 0; j < C; j++) {
      mB[j] = b1 * mB[j] + (1 - b1) * gB[j];
      vB[j] = b2 * vB[j] + (1 - b2) * gB[j] * gB[j];
      B[j] -= (lr * (mB[j] / t1)) / (Math.sqrt(vB[j] / t2) + eps);
    }
    onEpoch({ epoch: e, loss, trainAcc: accuracy(head, Htr.slice(0, train.length), Ytr.slice(0, train.length)) ?? 0, valAcc: accuracy(head, Hval, Yval) });
    // Give the page a moment to redraw every ~40ms of work, not after every epoch:
    // the camera loop can take a whole frame each time we yield.
    if (performance.now() - lastYield > 40) {
      await new Promise((r) => setTimeout(r, 0));
      lastYield = performance.now();
    }
  }

  const after = accuracy(head, Hval.length ? Hval : Hmine, Hval.length ? Yval : Ymine) ?? 0;
  const meta: StoredHead = {
    w: enc(W), b: enc(B), trainedAt: Date.now(), samples: samples.length,
    signs: [...new Set(samples.map((s) => s.id))], before, after,
  };
  localStorage.setItem(HEAD_KEY, JSON.stringify(meta));
  return { head, before, after, meta };
}

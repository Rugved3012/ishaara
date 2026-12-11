// A small multilayer perceptron, trained in training/train.py and run here in plain TypeScript.

export type Layer = { in: number; out: number; w: Float32Array; b: Float32Array };
export type Model = {
  classes: string[];
  featureSize: number;
  mean: Float32Array;
  scale: Float32Array;
  layers: Layer[];
};

type RawLayer = { in: number; out: number; w: string; b: string };
type RawModel = {
  classes: string[];
  featureSize: number;
  scaler: { mean: string; scale: string };
  layers: RawLayer[];
};

function decode(b64: string): Float32Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Float32Array(bytes.buffer);
}

let cached: Promise<Model> | null = null;

export function loadModel(): Promise<Model> {
  if (!cached) {
    cached = fetch("/model/isl-mlp.json")
      .then((r) => {
        if (!r.ok) throw new Error(`Model download failed (${r.status})`);
        return r.json() as Promise<RawModel>;
      })
      .then((m) => ({
        classes: m.classes,
        featureSize: m.featureSize,
        mean: decode(m.scaler.mean),
        scale: decode(m.scaler.scale),
        layers: m.layers.map((l) => ({ in: l.in, out: l.out, w: decode(l.w), b: decode(l.b) })),
      }));
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}

export function standardize(model: Model, x: Float32Array): Float32Array {
  const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) out[i] = (x[i] - model.mean[i]) / model.scale[i];
  return out;
}

function dense(layer: Layer, x: Float32Array, relu: boolean): Float32Array {
  const y = new Float32Array(layer.out);
  for (let j = 0; j < layer.out; j++) y[j] = layer.b[j];
  for (let i = 0; i < layer.in; i++) {
    const xi = x[i];
    if (xi === 0) continue;
    const row = i * layer.out;
    for (let j = 0; j < layer.out; j++) y[j] += xi * layer.w[row + j];
  }
  if (relu) for (let j = 0; j < layer.out; j++) if (y[j] < 0) y[j] = 0;
  return y;
}

export function softmax(z: Float32Array): Float32Array {
  let max = -Infinity;
  for (const v of z) if (v > max) max = v;
  const out = new Float32Array(z.length);
  let sum = 0;
  for (let i = 0; i < z.length; i++) {
    out[i] = Math.exp(z[i] - max);
    sum += out[i];
  }
  for (let i = 0; i < z.length; i++) out[i] /= sum;
  return out;
}

/** Activations of the last hidden layer (input to the output layer). */
export function hidden(model: Model, features: Float32Array): Float32Array {
  let h = standardize(model, features);
  for (let k = 0; k < model.layers.length - 1; k++) h = dense(model.layers[k], h, true);
  return h;
}

/** Class probabilities. Pass `head` to use a personalised output layer. */
export function predict(model: Model, features: Float32Array, head?: Layer): Float32Array {
  const h = hidden(model, features);
  const last = head ?? model.layers[model.layers.length - 1];
  return softmax(dense(last, h, false));
}

export function topK(model: Model, probs: Float32Array, k = 3) {
  return Array.from(probs)
    .map((p, i) => ({ id: model.classes[i], p }))
    .sort((a, b) => b.p - a.p)
    .slice(0, k);
}

export function denseForward(layer: Layer, x: Float32Array): Float32Array {
  return dense(layer, x, false);
}

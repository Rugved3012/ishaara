// Feature extraction shared with training/features.py.
// Keep the two files in sync: the model only works if the browser builds
// exactly the same numbers it saw during training.

export type Point = [number, number, number];
export type Hand = Point[]; // 21 MediaPipe landmarks, normalised image coords

export const FEATURE_SIZE = 130;
export const FINGER_NAMES = ["thumb", "index", "middle", "ring", "pinky"] as const;
export type FingerName = (typeof FINGER_NAMES)[number];

const FINGERS: number[][] = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [0, 9, 10, 11, 12],
  [0, 13, 14, 15, 16],
  [0, 17, 18, 19, 20],
];
const SCALE_POINTS = [5, 9, 13, 17];

export const HAND_CONNECTIONS: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];
export const PALM = [0, 1, 5, 9, 13, 17];

function toUnits(hand: Hand, aspect: number): Hand {
  return hand.map(([x, y, z]) => [x * aspect, y, z * aspect] as Point);
}

/** Sort hands left-to-right by wrist x in the raw (unmirrored) camera image. */
export function orderHands<T extends Hand>(hands: T[]): T[] {
  return [...hands].sort((a, b) => a[0][0] - b[0][0]);
}

function handScale(h: Hand): number {
  let total = 0;
  for (const i of SCALE_POINTS) {
    total += Math.hypot(h[i][0] - h[0][0], h[i][1] - h[0][1]);
  }
  return Math.max(total / SCALE_POINTS.length, 1e-6);
}

export function featurize(hands: Hand[], aspect = 1): Float32Array {
  const f = new Float32Array(FEATURE_SIZE);
  const hs = orderHands(hands.slice(0, 2).map((h) => toUnits(h, aspect)));
  if (hs.length === 0) return f;
  const a = hs[0];
  const sa = handScale(a);
  for (let i = 0; i < 21; i++) {
    for (let k = 0; k < 3; k++) f[i * 3 + k] = (a[i][k] - a[0][k]) / sa;
  }
  if (hs.length > 1) {
    const b = hs[1];
    const sb = handScale(b);
    for (let i = 0; i < 21; i++) {
      for (let k = 0; k < 3; k++) f[63 + i * 3 + k] = (b[i][k] - b[0][k]) / sb;
    }
    f[126] = 1;
    f[127] = (b[0][0] - a[0][0]) / sa;
    f[128] = (b[0][1] - a[0][1]) / sa;
    f[129] = Math.log(sb / sa);
  }
  return f;
}

/** Total bend (degrees) of each finger, thumb..pinky. 0 means straight. */
export function fingerCurls(hand: Hand, aspect = 1): number[] {
  const h = toUnits(hand, aspect);
  return FINGERS.map((chain) => {
    let total = 0;
    for (let i = 1; i < chain.length - 1; i++) {
      const p = h[chain[i - 1]], j = h[chain[i]], n = h[chain[i + 1]];
      const v1 = [p[0] - j[0], p[1] - j[1], p[2] - j[2]];
      const v2 = [n[0] - j[0], n[1] - j[1], n[2] - j[2]];
      const dot = v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2];
      const m = Math.hypot(...v1) * Math.hypot(...v2) + 1e-9;
      const c = Math.min(1, Math.max(-1, dot / m));
      total += 180 - (Math.acos(c) * 180) / Math.PI;
    }
    return total;
  });
}

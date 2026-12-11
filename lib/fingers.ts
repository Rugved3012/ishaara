// One colour per finger, used everywhere a hand is drawn (reference drawings,
// the live camera overlay, legends and coaching tips), so "index" always looks
// the same. Order thumb..pinky matches FINGER_NAMES in features.ts.
// Checked for colour-blind separation between neighbouring fingers; the
// legend and the tip text always name the finger too, so colour is never the
// only cue.

export type FingerStyle = { name: string; color: string; chain: number[] };

export const FINGER_STYLES: FingerStyle[] = [
  { name: "Thumb", color: "#e5631c", chain: [1, 2, 3, 4] },
  { name: "Index", color: "#257de0", chain: [5, 6, 7, 8] },
  { name: "Middle", color: "#00a888", chain: [9, 10, 11, 12] },
  { name: "Ring", color: "#6a4ce2", chain: [13, 14, 15, 16] },
  { name: "Pinky", color: "#e24d8b", chain: [17, 18, 19, 20] },
];

/** Same thresholds as describe() in training/train.py. */
export function fingerState(curl: number): "Straight" | "Bent" | "Folded" {
  if (curl < 55) return "Straight";
  if (curl > 110) return "Folded";
  return "Bent";
}

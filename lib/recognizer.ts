import { featurize, type Hand } from "./features";
import { predict, type Layer, type Model } from "./model";

export type Guess = { id: string; p: number };
export type Reading = { hands: Hand[]; aspect: number; probs: Float32Array | null; top: Guess[] };

/** Runs the classifier on every camera frame and smooths the output so it doesn't flicker. */
export class Recognizer {
  private smooth: Float32Array | null = null;
  constructor(private model: Model, private head?: Layer, private alpha = 0.45) {}

  setHead(head?: Layer) {
    this.head = head;
    this.smooth = null;
  }

  push(hands: Hand[], aspect: number): Reading {
    if (hands.length === 0) {
      this.smooth = null;
      return { hands, aspect, probs: null, top: [] };
    }
    const p = predict(this.model, featurize(hands, aspect), this.head);
    if (!this.smooth) this.smooth = p;
    else for (let i = 0; i < p.length; i++) this.smooth[i] = this.alpha * p[i] + (1 - this.alpha) * this.smooth[i];
    const top = Array.from(this.smooth)
      .map((v, i) => ({ id: this.model.classes[i], p: v }))
      .sort((a, b) => b.p - a.p)
      .slice(0, 3);
    return { hands, aspect, probs: this.smooth, top };
  }

  prob(id: string): number {
    if (!this.smooth) return 0;
    const i = this.model.classes.indexOf(id);
    return i < 0 ? 0 : this.smooth[i];
  }
}

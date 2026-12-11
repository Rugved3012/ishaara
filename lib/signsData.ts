// Build-time access to the sign reference data (used by server components).
import data from "@/public/model/signs.json";
import metricsData from "@/public/model/metrics.json";
import type { SignInfo } from "./signs";

export const SIGNS = (data as unknown as { signs: SignInfo[] }).signs;
export const METRICS = metricsData as unknown as {
  dataset: { name: string; source: string; images: number; imagesWithHands: number; perClassImages: number[]; perClassDetected: number[] };
  split: { train: number; test: number; trainAugmented: number };
  model: { type: string; hidden: number[]; params: number; epochs: number };
  testAccuracy: number;
  mirroredTestAccuracy: number;
  perClassAccuracy: number[];
  confusion: number[][];
  lossCurve: number[];
  valAccuracyCurve: number[];
  classes: string[];
  trainedAt: string;
};

export function getSign(id: string) {
  return SIGNS.find((s) => s.id === id);
}

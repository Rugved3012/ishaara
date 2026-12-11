"use client";

import LineChart, { CHART } from "./LineChart";

/** Loss and validation accuracy from the original training run (training/train.py). */
export default function TrainingCurves({ loss, valAcc }: { loss: number[]; valAcc: number[] }) {
  const accMin = Math.floor(Math.min(...valAcc) * 1000) / 1000;
  const lo = Math.min(0.99, accMin);
  const step = (1 - lo) / 4;
  return (
    <div className="grid gap-8 md:grid-cols-2">
      <LineChart
        title="Training loss (lower is better)"
        series={[{ name: "Loss", values: loss, color: CHART.s1 }]}
        yMin={0}
        yMax={0.3}
        yTicks={[0, 0.1, 0.2, 0.3]}
        format={(v) => v.toFixed(v < 0.01 && v > 0 ? 3 : 2)}
      />
      <LineChart
        title="Accuracy on validation images"
        series={[{ name: "Accuracy", values: valAcc, color: CHART.s1 }]}
        yMin={lo}
        yMax={1}
        yTicks={[0, 1, 2, 3, 4].map((k) => Math.round((lo + k * step) * 10000) / 10000)}
        format={(v) => `${(v * 100).toFixed(2).replace(/\.?0+$/, "")}%`}
      />
    </div>
  );
}

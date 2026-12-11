import type { Metadata } from "next";
import { Suspense } from "react";
import { SIGNS } from "@/lib/signsData";
import Train from "./Train";

export const metadata: Metadata = {
  title: "Train on your hand",
  description: "Record your own ISL signs and fine-tune the recogniser to your hands, right in your browser.",
};

export default function TrainPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="text-[2.8rem] font-bold tracking-[-0.025em]">Train on your hand</h1>
      <p className="mt-3 max-w-[42rem] text-lg text-slate">
        Everyone signs a little differently. If Ishaara struggles with your hands, record a few examples and retrain it
        for you in under a minute.
      </p>
      <Suspense fallback={<div className="mt-8 h-[32rem] rounded-[28px] bg-mist" />}>
        <Train signs={SIGNS} />
      </Suspense>
    </div>
  );
}

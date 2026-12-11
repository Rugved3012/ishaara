import type { Metadata } from "next";
import { Suspense } from "react";
import { SIGNS } from "@/lib/signsData";
import Practice from "./Practice";

export const metadata: Metadata = {
  title: "Practise with your camera",
  description: "Sign ISL letters, numbers, words and short sentences to your webcam and get finger-by-finger feedback.",
};

export default function PracticePage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="text-[2.8rem] font-bold tracking-[-0.025em]">Practise</h1>
      <p className="mt-3 max-w-[40rem] text-lg text-slate">
        Make the sign and hold it steady. Go through A to Z and 1 to 9 in order, mix them up for review, or spell words and sentences letter by letter.
      </p>
      <Suspense fallback={<div className="mt-[4.5rem] aspect-[4/3] w-full rounded-[28px] bg-mist lg:w-[57%]" />}>
        <Practice signs={SIGNS} />
      </Suspense>
    </div>
  );
}

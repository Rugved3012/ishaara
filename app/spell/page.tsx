import type { Metadata } from "next";
import Spell from "./Spell";

export const metadata: Metadata = {
  title: "Fingerspell words",
  description: "Fingerspell words in ISL to your webcam and have them typed out and read aloud.",
};

export default function SpellPage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="text-[2.8rem] font-bold tracking-[-0.025em]">Spell it out</h1>
      <p className="mt-3 max-w-[40rem] text-lg text-slate">
        Fingerspell a word, one letter at a time. Hold each letter until it&apos;s typed, then read the word aloud or copy
        it.
      </p>
      <Spell />
    </div>
  );
}

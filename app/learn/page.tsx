import type { Metadata } from "next";
import Link from "next/link";
import HandSkeleton, { FingerLegend } from "@/components/HandSkeleton";
import ProgressDot from "@/components/ProgressDot";
import { SIGNS } from "@/lib/signsData";

export const metadata: Metadata = { title: "Learn the ISL alphabet and numbers" };

export default function LearnPage() {
  const numbers = SIGNS.filter((s) => s.kind === "number");
  const letters = SIGNS.filter((s) => s.kind === "letter");
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="text-[2.8rem] font-bold tracking-[-0.025em]">Learn the signs</h1>
      <p className="mt-3 max-w-[40rem] text-lg text-slate">
        Pick a sign to see the hand shape up close. Drawings are mirrored, so copy them the way you would copy your
        reflection.
      </p>
      <FingerLegend className="mt-5" />
      <Group title="Letters A to Z" signs={letters} />
      <Group title="Numbers 1 to 9" signs={numbers} />
    </div>
  );
}

function Group({ title, signs }: { title: string; signs: typeof SIGNS }) {
  return (
    <section className="mt-10">
      <h2 className="text-2xl">{title}</h2>
      <ul className="mt-4 grid grid-cols-2 gap-3 min-[460px]:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6">
        {signs.map((s) => (
          <li key={s.id}>
            <Link
              href={`/learn/${s.id}`}
              className="plate group relative flex flex-col rounded-2xl border border-line p-2 transition hover:-translate-y-0.5 hover:border-neel/40 hover:shadow-[0_14px_30px_-18px_rgba(28,37,102,0.45)]"
              aria-label={`${s.kind === "number" ? "Number" : "Letter"} ${s.id}, ${s.hands === 2 ? "both hands" : "one hand"}`}
            >
              <ProgressDot id={s.id} />
              <HandSkeleton hands={s.reference} className="aspect-square w-full" />
              <span className="flex items-end justify-between gap-2 px-1.5 pb-1">
                <span className="glyph text-[2.1rem] text-neel">{s.id}</span>
                <span className="text-xs text-slate">{s.hands === 2 ? "Both hands" : "One hand"}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

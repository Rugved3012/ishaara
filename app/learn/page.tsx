import type { Metadata } from "next";
import Link from "next/link";
import HandSkeleton from "@/components/HandSkeleton";
import ProgressDot from "@/components/ProgressDot";
import { SIGNS } from "@/lib/signsData";

export const metadata: Metadata = { title: "Learn the ISL alphabet and numbers" };

export default function LearnPage() {
  const numbers = SIGNS.filter((s) => s.kind === "number");
  const letters = SIGNS.filter((s) => s.kind === "letter");
  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <h1 className="text-4xl font-extrabold">Learn the signs</h1>
      <p className="mt-3 max-w-[40rem] text-lg text-slate">
        Pick a sign to see the hand shape up close. Drawings are mirrored, so copy them the way you would copy your
        reflection.
      </p>
      <Group title="Letters A to Z" signs={letters} />
      <Group title="Numbers 1 to 9" signs={numbers} />
    </div>
  );
}

function Group({ title, signs }: { title: string; signs: typeof SIGNS }) {
  return (
    <section className="mt-10">
      <h2 className="text-2xl font-bold">{title}</h2>
      <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-7">
        {signs.map((s) => (
          <li key={s.id}>
            <Link
              href={`/learn/${s.id}`}
              className="group relative flex flex-col items-center rounded-2xl border border-line bg-white px-2 pb-3 pt-2 transition-colors hover:border-neel"
              aria-label={`${s.kind === "number" ? "Number" : "Letter"} ${s.id}, ${s.hands === 2 ? "both hands" : "one hand"}`}
            >
              <ProgressDot id={s.id} />
              <HandSkeleton hands={s.reference} className="aspect-square w-full" />
              <span className="font-display text-3xl font-bold leading-none">{s.id}</span>
              <span className="mt-1 text-xs text-slate">{s.hands === 2 ? "Both hands" : "One hand"}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

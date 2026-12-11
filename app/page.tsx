import Link from "next/link";
import HeroSpeller from "@/components/HeroSpeller";
import HandSkeleton from "@/components/HandSkeleton";
import { METRICS, SIGNS, getSign } from "@/lib/signsData";
import type { Hand } from "@/lib/features";

const WORD = "ISHAARA";

export default function Home() {
  const poses: Record<string, Hand[]> = {};
  for (const id of new Set(WORD.split(""))) poses[id] = getSign(id)!.reference;
  const sample = ["A", "V", "5"].map((id) => getSign(id)!);

  return (
    <>
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-12 md:grid-cols-[1fr_1fr] md:pt-20">
        <div>
          <h1 className="text-[2.6rem] font-bold leading-[1.02] tracking-[-0.025em] text-neel sm:text-[3.6rem]">
            Learn Indian Sign Language with your webcam.
          </h1>
          <p className="mt-6 max-w-[32rem] text-lg text-slate">
            Start with the ISL alphabet and numbers. Ishaara watches your hands, tells you which finger to fix, and can
            learn the way you sign.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            <Link href="/learn" className="rounded-full bg-neel px-7 py-3.5 font-display text-lg font-semibold text-paper shadow-[0_10px_24px_-12px_rgba(28,37,102,0.7)] hover:bg-neel-soft">
              Start learning
            </Link>
            <Link href="/practice" className="rounded-full border border-neel/25 bg-white px-7 py-3.5 font-display text-lg font-semibold text-neel hover:border-neel">
              Practise with camera
            </Link>
          </div>
          <p className="mt-6 text-sm text-slate">Free, no sign-up. Your camera stays on your device.</p>
        </div>
        <HeroSpeller word={WORD} poses={poses} />
      </section>

      <section className="border-t border-line">
        <div className="mx-auto max-w-6xl px-5 py-16">
          <h2 className="text-[2.2rem]">From first sign to spelling words</h2>
          <ol className="mt-10 grid gap-10 md:grid-cols-3 md:gap-8">
            <Step n={1} title="Learn the shape" href="/learn" link="Browse all 35 signs">
              Every ISL letter and number, drawn from real hands, with what each finger should do.
            </Step>
            <Step n={2} title="Practise with feedback" href="/practice" link="Start practising">
              Your webcam checks the sign as you make it, with tips like &ldquo;curl your index finger more&rdquo;. Signs
              you miss come back more often.
            </Step>
            <Step n={3} title="Spell it out loud" href="/spell" link="Try spelling">
              Fingerspell a word letter by letter and Ishaara reads it aloud, so you can talk with someone who doesn&apos;t sign.
            </Step>
          </ol>
        </div>
      </section>

      <section className="bg-neel text-paper">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-16 md:grid-cols-[1fr_1.1fr]">
          <div>
            <h2 className="text-[2.2rem] text-paper">Trained on {METRICS.dataset.imagesWithHands.toLocaleString("en-IN")} ISL hand images</h2>
            <p className="mt-4 max-w-[34rem] text-paper/80">
              We turned each photo into 21 points per hand and trained a small neural network on them. It runs in your
              browser, so it works offline once loaded. See the accuracy, the mistakes it makes, and its limits.
            </p>
            <Link href="/model" className="mt-6 inline-block font-semibold text-paper underline decoration-haldi decoration-2 underline-offset-4 hover:decoration-paper">
              How the model works
            </Link>
          </div>
          <ul className="grid grid-cols-3 gap-3 sm:gap-4">
            {sample.map((s) => (
              <li key={s.id}>
                <Link href={`/learn/${s.id}`} className="plate block rounded-2xl p-2 transition-transform hover:-translate-y-0.5 sm:p-3">
                  <HandSkeleton hands={s.reference} className="aspect-square w-full" title={`Hand shape for ${s.id}`} />
                  <span className="glyph block px-1 pb-1 text-3xl text-neel">{s.id}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-12 px-5 py-16 md:grid-cols-2 md:gap-0 md:divide-x md:divide-line">
        <div className="md:pr-12">
          <h2 className="text-2xl">Make it recognise your hands</h2>
          <p className="mt-3 text-slate">
            Everyone signs a little differently. Record a few seconds of each sign and Ishaara fine-tunes its last layer
            on your hand, right in the browser. You&apos;ll see the training happen and how much it improved.
          </p>
          <Link href="/train" className="mt-5 inline-block font-semibold underline decoration-haldi decoration-2 underline-offset-4 hover:decoration-neel">
            Train on your hand
          </Link>
        </div>
        <div className="md:pl-12">
          <h2 className="text-2xl">Need to communicate right now?</h2>
          <p className="mt-3 text-slate">
            The help card shows phrases like &ldquo;I am deaf, please write it down&rdquo; in large English and Hindi text,
            and can read them aloud.
          </p>
          <Link href="/help" className="mt-5 inline-block font-semibold text-sindoor underline decoration-2 underline-offset-4">
            Open the help card
          </Link>
        </div>
      </section>
      <p className="sr-only">{SIGNS.length} signs available.</p>
    </>
  );
}

function Step({ n, title, children, href, link }: { n: number; title: string; children: React.ReactNode; href: string; link: string }) {
  return (
    <li className="flex gap-4">
      <span className="glyph w-12 shrink-0 text-[3.2rem] text-neel/20" aria-hidden="true">
        {n}
      </span>
      <div>
        <h3 className="text-xl">{title}</h3>
        <p className="mt-1.5 text-slate">{children}</p>
        <Link href={href} className="mt-2 inline-block font-semibold underline decoration-haldi decoration-2 underline-offset-4 hover:decoration-neel">
          {link}
        </Link>
      </div>
    </li>
  );
}

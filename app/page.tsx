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
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-10 md:grid-cols-[1.05fr_1fr] md:pt-16">
        <div>
          <h1 className="text-4xl font-extrabold text-neel sm:text-5xl">
            Learn Indian Sign Language with your webcam.
          </h1>
          <p className="mt-5 max-w-[34rem] text-lg text-slate">
            Start with the ISL alphabet and numbers. Ishaara watches your hands, tells you which finger to fix, and can
            learn the way you sign.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/learn" className="rounded-full bg-neel px-6 py-3 font-display text-lg font-semibold text-paper hover:bg-neel-soft">
              Start learning
            </Link>
            <Link href="/practice" className="rounded-full border-2 border-neel px-6 py-2.5 font-display text-lg font-semibold text-neel hover:bg-mist">
              Practise with camera
            </Link>
          </div>
          <p className="mt-5 text-sm text-slate">Free, no sign-up. Your camera stays on your device.</p>
        </div>
        <HeroSpeller word={WORD} poses={poses} />
      </section>

      <section className="border-y border-line bg-white/60">
        <div className="mx-auto max-w-6xl px-5 py-14">
          <h2 className="text-3xl font-bold">From first sign to spelling words</h2>
          <ol className="mt-8 grid gap-8 md:grid-cols-3">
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

      <section className="mx-auto grid max-w-6xl gap-10 px-5 py-16 md:grid-cols-2">
        <div className="rounded-[28px] border border-line bg-white p-7">
          <h2 className="text-2xl font-bold">Trained on {METRICS.dataset.imagesWithHands.toLocaleString("en-IN")} ISL hand images</h2>
          <p className="mt-3 text-slate">
            We turned each photo into 21 points per hand and trained a small neural network on them. It runs in your
            browser, so it works offline once loaded. See the accuracy, the mistakes it makes, and its limits.
          </p>
          <div className="mt-5 flex gap-3" aria-hidden="true">
            {sample.map((s) => (
              <div key={s.id} className="w-24 rounded-2xl bg-mist p-2">
                <HandSkeleton hands={s.reference} className="h-auto w-full" />
              </div>
            ))}
          </div>
          <Link href="/model" className="mt-6 inline-block font-semibold underline decoration-haldi decoration-2 underline-offset-4 hover:decoration-neel">
            How the model works
          </Link>
        </div>
        <div className="rounded-[28px] border border-line bg-white p-7">
          <h2 className="text-2xl font-bold">Make it recognise your hands</h2>
          <p className="mt-3 text-slate">
            Everyone signs a little differently. Record a few seconds of each sign and Ishaara fine-tunes its last layer
            on your hand, right in the browser. You&apos;ll see the training happen and how much it improved.
          </p>
          <Link href="/train" className="mt-6 inline-block font-semibold underline decoration-haldi decoration-2 underline-offset-4 hover:decoration-neel">
            Train on your hand
          </Link>
          <hr className="my-7 border-line" />
          <h2 className="text-2xl font-bold">Need to communicate right now?</h2>
          <p className="mt-3 text-slate">
            The help card shows phrases like &ldquo;I am deaf, please write it down&rdquo; in large English and Hindi text,
            and can read them aloud.
          </p>
          <Link href="/help" className="mt-6 inline-block font-semibold text-sindoor underline decoration-2 underline-offset-4">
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
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-haldi font-display text-xl font-bold text-neel" aria-hidden="true">
        {n}
      </span>
      <div>
        <h3 className="text-xl font-bold">{title}</h3>
        <p className="mt-1.5 text-slate">{children}</p>
        <Link href={href} className="mt-2 inline-block font-semibold underline decoration-haldi decoration-2 underline-offset-4 hover:decoration-neel">
          {link}
        </Link>
      </div>
    </li>
  );
}

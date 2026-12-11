import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import HandSkeleton from "@/components/HandSkeleton";
import { SIGNS, getSign } from "@/lib/signsData";

export function generateStaticParams() {
  return SIGNS.map((s) => ({ sign: s.id }));
}

export async function generateMetadata(props: PageProps<"/learn/[sign]">): Promise<Metadata> {
  const { sign } = await props.params;
  const s = getSign(sign);
  return { title: s ? `ISL ${s.kind === "number" ? "number" : "letter"} ${s.id}` : "Sign" };
}

export default async function SignPage(props: PageProps<"/learn/[sign]">) {
  const { sign } = await props.params;
  const s = getSign(sign);
  if (!s) notFound();
  const i = SIGNS.indexOf(s);
  const prev = SIGNS[(i - 1 + SIGNS.length) % SIGNS.length];
  const next = SIGNS[(i + 1) % SIGNS.length];
  const name = `${s.kind === "number" ? "Number" : "Letter"} ${s.id}`;

  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <Link href="/learn" className="text-sm font-semibold text-slate hover:text-neel">
        All signs
      </Link>
      <div className="mt-4 grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="rounded-[32px] bg-neel p-6 sm:p-10">
          <HandSkeleton hands={s.reference} tone="light" strokeScale={1.2} className="mx-auto aspect-square w-full max-w-[460px]" title={`Hand shape for ${name}`} />
        </div>
        <div className="flex flex-col">
          <p className="font-display text-[7rem] font-extrabold leading-none text-neel" aria-hidden="true">{s.id}</p>
          <h1 className="mt-2 text-3xl font-bold">{name}</h1>
          <p className="mt-1 text-slate">{s.hands === 2 ? "Uses both hands." : "Uses one hand."}</p>

          <dl className="mt-6 space-y-4">
            {s.description.map((d) => (
              <div key={d.hand} className="rounded-2xl border border-line bg-white p-4">
                <dt className="font-display text-lg font-semibold">{d.hand}</dt>
                <dd className="mt-1 text-slate">{d.text}.</dd>
              </div>
            ))}
          </dl>

          {s.overlap && (
            <p className="mt-4 rounded-2xl bg-haldi-soft p-4 text-neel">
              The hands overlap in this sign, so the camera sometimes sees only one of them. That&apos;s fine: keep both
              hands in the frame and hold the shape.
            </p>
          )}
          <p className="mt-4 text-sm text-slate">
            The drawing is mirrored, like your camera view. Left-handed? Swap the hands: Ishaara recognises both ways.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={`/practice?sign=${s.id}`} className="rounded-full bg-neel px-6 py-3 font-display text-lg font-semibold text-paper hover:bg-neel-soft">
              Practise {s.id} with camera
            </Link>
          </div>
          <nav className="mt-auto flex justify-between pt-10 text-sm font-semibold" aria-label="Other signs">
            <Link href={`/learn/${prev.id}`} className="rounded-full px-4 py-2 hover:bg-mist">Previous: {prev.id}</Link>
            <Link href={`/learn/${next.id}`} className="rounded-full px-4 py-2 hover:bg-mist">Next: {next.id}</Link>
          </nav>
        </div>
      </div>
    </div>
  );
}

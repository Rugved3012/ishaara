import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import HandSkeleton, { FingerLegend } from "@/components/HandSkeleton";
import { FINGER_STYLES, fingerState } from "@/lib/fingers";
import { SIGNS, getSign } from "@/lib/signsData";

export function generateStaticParams() {
  return SIGNS.map((s) => ({ sign: s.id }));
}

export async function generateMetadata(props: PageProps<"/learn/[sign]">): Promise<Metadata> {
  const { sign } = await props.params;
  const s = getSign(sign) ?? getSign(sign.toUpperCase());
  return { title: s ? `ISL ${s.kind === "number" ? "number" : "letter"} ${s.id}` : "Page not found" };
}

export default async function SignPage(props: PageProps<"/learn/[sign]">) {
  const { sign } = await props.params;
  const s = getSign(sign);
  if (!s) {
    // Typed links like /learn/a go to the sign's page.
    const upper = getSign(sign.toUpperCase());
    if (upper) permanentRedirect(`/learn/${upper.id}`);
    notFound();
  }
  const i = SIGNS.indexOf(s);
  const prev = SIGNS[(i - 1 + SIGNS.length) % SIGNS.length];
  const next = SIGNS[(i + 1) % SIGNS.length];
  const name = `${s.kind === "number" ? "Number" : "Letter"} ${s.id}`;
  // Per-finger bend for each hand, labelled the same way as the descriptions.
  const hands = s.curls
    .map((c, i) => (c ? { label: s.description[i]?.hand ?? "Hand", curls: c.mean } : null))
    .filter((h): h is { label: string; curls: number[] } => h !== null);

  return (
    <div className="mx-auto max-w-6xl px-5 py-10">
      <Link href="/learn" className="text-sm font-semibold text-slate hover:text-neel">
        All signs
      </Link>
      <div className="mt-4 grid gap-10 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <figure className="plate lift flex flex-col self-start rounded-[28px] border border-line p-5 sm:p-8">
          <HandSkeleton hands={s.reference} strokeScale={1.1} className="mx-auto aspect-square w-full max-w-[480px]" title={`Hand shape for ${name}`} />
          <figcaption className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <FingerLegend />
            <span className="text-sm text-slate">Mirrored, like your camera</span>
          </figcaption>
        </figure>
        <div className="flex flex-col">
          <div className="flex items-end gap-5">
            <p className="glyph text-[8.5rem] text-neel" aria-hidden="true">{s.id}</p>
            <div className="pb-2">
              <h1 className="text-3xl">{name}</h1>
              <p className="mt-1 text-slate">{s.hands === 2 ? "Uses both hands" : "Uses one hand"}</p>
            </div>
          </div>

          <div className={`mt-8 grid gap-6 ${hands.length > 1 ? "sm:grid-cols-2" : ""}`}>
            {hands.map((h) => (
              <section key={h.label}>
                <h2 className="text-lg">{h.label}</h2>
                <ul className="mt-3 space-y-2.5">
                  {FINGER_STYLES.map((f, i) => (
                    <li key={f.name} className="grid grid-cols-[4.5rem_minmax(0,1fr)_4.5rem] items-center gap-3 text-[0.95rem]">
                      <span className="flex items-center gap-2 text-neel">
                        <span className="h-2 w-2 rounded-full" style={{ background: f.color }} aria-hidden="true" />
                        {f.name}
                      </span>
                      <span className="h-1.5 overflow-hidden rounded-full bg-mist" aria-hidden="true">
                        <span className="block h-full rounded-full" style={{ width: `${Math.min(100, (h.curls[i] / 200) * 100)}%`, background: f.color }} />
                      </span>
                      <span className="text-right text-slate">{fingerState(h.curls[i])}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <p className="mt-3 text-sm text-slate">The bar shows how far each finger bends, from straight to fully folded.</p>

          {s.overlap && (
            <p className="mt-5 border-l-4 border-haldi bg-haldi-soft/60 py-3 pl-4 pr-3 text-neel">
              The hands overlap in this sign, so the camera sometimes sees only one of them. That&apos;s fine: keep both
              hands in the frame and hold the shape.
            </p>
          )}
          <p className="mt-4 text-sm text-slate">Left-handed? Swap the hands: Ishaara recognises both ways.</p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={`/practice?sign=${s.id}`} className="rounded-full bg-neel px-6 py-3 font-display text-lg font-semibold text-paper hover:bg-neel-soft">
              Practise {s.id} with camera
            </Link>
          </div>
          <nav className="mt-auto flex justify-between gap-4 pt-10 font-semibold" aria-label="Other signs">
            <Link href={`/learn/${prev.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-2.5 hover:border-neel">
              <span className="text-sm text-slate">Previous</span>
              <span className="glyph text-2xl">{prev.id}</span>
            </Link>
            <Link href={`/learn/${next.id}`} className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-2.5 hover:border-neel">
              <span className="text-sm text-slate">Next</span>
              <span className="glyph text-2xl">{next.id}</span>
            </Link>
          </nav>
        </div>
      </div>
    </div>
  );
}

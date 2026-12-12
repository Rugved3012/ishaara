import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col items-start px-5 py-16 sm:py-24">
      <p className="glyph text-[6rem] leading-none text-neel/15 sm:text-[8rem]" aria-hidden="true">404</p>
      <h1 className="mt-4 text-[2.4rem] font-bold tracking-[-0.025em] sm:text-[2.8rem]">We couldn&apos;t find that page</h1>
      <p className="mt-3 max-w-[36rem] text-lg text-slate">
        The link may be old or mistyped. Signs live at addresses like <span className="font-semibold text-neel">/learn/A</span> or{" "}
        <span className="font-semibold text-neel">/learn/7</span>.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/learn" className="rounded-full bg-neel px-6 py-3 font-display text-lg font-semibold text-paper hover:bg-neel-soft">
          Browse all signs
        </Link>
        <Link href="/" className="rounded-full border border-neel/25 bg-white px-6 py-3 font-display text-lg font-semibold text-neel hover:border-neel">
          Go to the home page
        </Link>
        <Link href="/help" className="rounded-full border-2 border-sindoor px-6 py-2.5 font-display text-lg font-semibold text-sindoor hover:bg-sindoor hover:text-paper">
          Help card
        </Link>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const LINKS = [
  { href: "/learn", label: "Learn" },
  { href: "/practice", label: "Practise" },
  { href: "/spell", label: "Spell" },
  { href: "/train", label: "Train on your hand" },
  { href: "/model", label: "How it works" },
];

export default function Nav() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const isActive = (href: string) => path === href || path.startsWith(href + "/");

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl items-center gap-4 px-5 py-3" aria-label="Main">
        <Link href="/" className="flex items-center gap-2 font-display text-xl font-bold text-neel" onClick={() => setOpen(false)}>
          <Logo />
          Ishaara
        </Link>
        <ul className="ml-auto hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                aria-current={isActive(l.href) ? "page" : undefined}
                className={`rounded-full px-3.5 py-1.5 text-[0.95rem] font-medium transition-colors ${
                  isActive(l.href) ? "bg-neel text-paper" : "text-slate hover:bg-mist hover:text-neel"
                }`}
              >
                {l.label}
              </Link>
            </li>
          ))}
          <li>
            <Link
              href="/help"
              aria-current={isActive("/help") ? "page" : undefined}
              className="ml-2 rounded-full border-2 border-sindoor px-3.5 py-1 text-[0.95rem] font-semibold text-sindoor hover:bg-sindoor hover:text-paper"
            >
              Help card
            </Link>
          </li>
        </ul>
        <button
          className="ml-auto rounded-full px-3 py-1.5 font-medium text-neel hover:bg-mist md:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen((o) => !o)}
        >
          {open ? "Close" : "Menu"}
        </button>
      </nav>
      {open && (
        <ul id="mobile-menu" className="flex flex-col gap-1 border-t border-line px-5 py-3 md:hidden">
          {[...LINKS, { href: "/help", label: "Help card" }].map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                onClick={() => setOpen(false)}
                aria-current={isActive(l.href) ? "page" : undefined}
                className={`block rounded-xl px-3 py-2 font-medium ${isActive(l.href) ? "bg-neel text-paper" : "text-neel hover:bg-mist"}`}
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}

function Logo() {
  // Five fingertips over a palm: the hand-landmark dots that the whole app is built on.
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
      <path d="M8 24 L6 15 M11 23 L10 8 M14 23 L14 6 M17 23 L18 8 M20 24 L23 13" stroke="#1c2566" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="6" cy="15" r="2.6" fill="#f2b300" />
      <circle cx="10" cy="8" r="2.6" fill="#f2b300" />
      <circle cx="14" cy="6" r="2.6" fill="#f2b300" />
      <circle cx="18" cy="8" r="2.6" fill="#f2b300" />
      <circle cx="23" cy="13" r="2.6" fill="#f2b300" />
    </svg>
  );
}

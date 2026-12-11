"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

type Phrase = { id: string; en: string; hi: string; needs?: "name" | "contact" };

const PHRASES: Phrase[] = [
  { id: "deaf", en: "I am deaf. Please write it down.", hi: "मैं बधिर हूँ। कृपया लिखकर बताइए।" },
  { id: "sign", en: "I use sign language. Please face me and speak slowly.", hi: "मेरी भाषा सांकेतिक भाषा है। कृपया मेरी ओर देखकर धीरे बोलिए।" },
  { id: "write", en: "Please show me on paper or on your phone.", hi: "कृपया कागज़ पर या अपने फ़ोन पर लिखकर दिखाइए।" },
  { id: "help", en: "I need help.", hi: "मुझे मदद चाहिए।" },
  { id: "doctor", en: "I need a doctor.", hi: "मुझे डॉक्टर की ज़रूरत है।" },
  { id: "police", en: "Please call the police. The emergency number is 112.", hi: "कृपया पुलिस को बुलाइए। आपातकालीन नंबर 112 है।" },
  { id: "contact", en: "Please call this number for me:", hi: "कृपया मेरे लिए इस नंबर पर फ़ोन कीजिए:", needs: "contact" },
  { id: "name", en: "My name is", hi: "मेरा नाम है", needs: "name" },
  { id: "toilet", en: "Where is the toilet?", hi: "शौचालय कहाँ है?" },
  { id: "thanks", en: "Thank you for your patience.", hi: "धैर्य रखने के लिए धन्यवाद।" },
];

const KEY = "ishaara.helpcard.v1";
type Saved = { name: string; contact: string };
const EMPTY: Saved = { name: "", contact: "" };
let cacheRaw: string | null = null;
let cacheVal: Saved = EMPTY;

function readSaved(): Saved {
  const raw = localStorage.getItem(KEY);
  if (raw !== cacheRaw) {
    cacheRaw = raw;
    try {
      cacheVal = { ...EMPTY, ...(raw ? (JSON.parse(raw) as Saved) : {}) };
    } catch {
      cacheVal = EMPTY;
    }
  }
  return cacheVal;
}
function subscribe(cb: () => void) {
  window.addEventListener("ishaara-helpcard", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("ishaara-helpcard", cb);
    window.removeEventListener("storage", cb);
  };
}
function save(v: Saved) {
  localStorage.setItem(KEY, JSON.stringify(v));
  window.dispatchEvent(new Event("ishaara-helpcard"));
}

function speak(text: string, lang: "en-IN" | "hi-IN") {
  if (typeof speechSynthesis === "undefined") return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voices = speechSynthesis.getVoices();
  const v = voices.find((x) => x.lang === lang) ?? voices.find((x) => x.lang.startsWith(lang.slice(0, 2)));
  if (v) u.voice = v;
  u.lang = lang;
  u.rate = 0.9;
  speechSynthesis.speak(u);
}

/** Fill in a phrase's blank (name or phone number), if it has one. */
function complete(p: Phrase, s: Saved) {
  if (p.needs === "name") return { en: s.name ? `${p.en} ${s.name}.` : `${p.en} …`, hi: s.name ? `मेरा नाम ${s.name} है।` : "मेरा नाम … है।", extra: "" };
  if (p.needs === "contact") return { en: p.en, hi: p.hi, extra: s.contact || "…" };
  return { en: p.en, hi: p.hi, extra: "" };
}

export default function HelpCards() {
  const saved = useSyncExternalStore(subscribe, readSaved, () => EMPTY);
  const [open, setOpen] = useState<Phrase | null>(null);

  return (
    <>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {PHRASES.map((p, i) => {
          const c = complete(p, saved);
          const first = i === 0;
          return (
            <li key={p.id} className={first ? "sm:col-span-2" : ""}>
              <button
                onClick={() => setOpen(p)}
                className={`group flex h-full w-full flex-col items-start rounded-[24px] border-2 p-5 text-left transition-colors sm:p-6 ${
                  first ? "border-sindoor bg-white hover:bg-sindoor-soft" : "border-line bg-white hover:border-neel"
                }`}
              >
                <span className={`font-display font-bold leading-tight ${first ? "text-3xl sm:text-4xl" : "text-2xl"}`}>{c.en}</span>
                <span lang="hi" className={`mt-2 text-slate ${first ? "text-2xl" : "text-xl"}`}>{c.hi}</span>
                {p.needs === "contact" && (
                  <span className="mt-2 font-display text-2xl font-bold tabular-nums">{saved.contact || "Add a number below"}</span>
                )}
                <span className="mt-auto pt-4 text-sm font-semibold text-neel underline-offset-2 group-hover:underline">Show full screen</span>
              </button>
            </li>
          );
        })}
      </ul>

      <section className="mt-10 rounded-[28px] bg-mist p-5 sm:p-6" aria-labelledby="fill-h">
        <h2 id="fill-h" className="text-xl font-bold">Fill in your details</h2>
        <p className="mt-1 text-sm text-slate">Saved only on this device, so they&apos;re ready on the name and phone cards.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="font-medium">Your name</span>
            <input
              value={saved.name}
              onChange={(e) => save({ ...saved, name: e.target.value })}
              className="mt-1 w-full rounded-xl border border-line bg-white px-4 py-2.5 text-lg"
              autoComplete="name"
            />
          </label>
          <label className="block">
            <span className="font-medium">Phone number to call for you</span>
            <input
              value={saved.contact}
              onChange={(e) => save({ ...saved, contact: e.target.value })}
              className="mt-1 w-full rounded-xl border border-line bg-white px-4 py-2.5 text-lg tabular-nums"
              inputMode="tel"
              autoComplete="tel"
            />
          </label>
        </div>
      </section>

      {open && <FullCard phrase={open} saved={saved} onClose={() => setOpen(null)} />}
    </>
  );
}

function FullCard({ phrase, saved, onClose }: { phrase: Phrase; saved: Saved; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [flipped, setFlipped] = useState(false);
  const c = complete(phrase, saved);

  const close = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    speechSynthesis?.cancel();
    onClose();
  }, [onClose]);

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    ref.current?.requestFullscreen?.().catch(() => {});
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onFs = () => {
      if (!document.fullscreenElement) onClose();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFs);
      prev?.focus();
    };
  }, [close, onClose]);

  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label={c.en} className="fixed inset-0 z-50 flex flex-col bg-white text-neel">
      <div className={`flex flex-1 flex-col items-center justify-center gap-6 px-6 text-center transition-transform ${flipped ? "rotate-180" : ""}`}>
        <p className="max-w-[18ch] font-display text-[clamp(2.5rem,7vw,6rem)] font-extrabold leading-[1.05]">{c.en}</p>
        <p lang="hi" className="max-w-[22ch] text-[clamp(1.75rem,5vw,4rem)] font-semibold leading-snug text-neel-soft">{c.hi}</p>
        {c.extra && <p className="font-display text-[clamp(2.5rem,8vw,6.5rem)] font-extrabold tabular-nums">{c.extra}</p>}
      </div>
      <div className="flex flex-wrap justify-center gap-2 border-t border-line bg-paper p-4">
        <button onClick={() => speak(`${c.en} ${c.extra}`, "en-IN")} className="rounded-full bg-neel px-5 py-2.5 font-medium text-paper hover:bg-neel-soft">
          Read aloud in English
        </button>
        <button onClick={() => speak(`${c.hi} ${c.extra}`, "hi-IN")} className="rounded-full bg-neel px-5 py-2.5 font-medium text-paper hover:bg-neel-soft">
          हिंदी में सुनाएँ
        </button>
        <button onClick={() => setFlipped((f) => !f)} aria-pressed={flipped} className="rounded-full border border-neel px-5 py-2.5 font-medium hover:bg-white">
          Turn text to face the other person
        </button>
        <button ref={closeRef} onClick={close} className="rounded-full border border-neel px-5 py-2.5 font-medium hover:bg-white">
          Close
        </button>
      </div>
    </div>
  );
}

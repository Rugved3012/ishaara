import type { Guess } from "@/lib/recognizer";
import type { Tip } from "@/lib/feedback";
import { FINGER_STYLES } from "@/lib/fingers";

/** The model's top three guesses for the current frame, as bars. */
export function GuessBars({ top, target, label = "What the model sees" }: { top: Guess[]; target?: string; label?: string }) {
  const rows = top.length ? top : [];
  return (
    <div>
      <h3 className="font-display text-lg font-semibold">{label}</h3>
      {rows.length === 0 ? (
        <p className="mt-2 text-sm text-slate">No hand in view yet.</p>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {rows.map((g) => {
            const pct = Math.round(g.p * 100);
            const hit = g.id === target;
            return (
              <li key={g.id} className="grid grid-cols-[2rem_minmax(0,1fr)_3rem] items-center gap-3">
                <span className={`font-display text-xl font-bold leading-none ${hit ? "text-leaf" : "text-neel"}`}>{g.id}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-mist">
                  <span
                    className={`block h-full rounded-full ${hit ? "bg-leaf" : "bg-neel-soft"}`}
                    style={{ width: `${Math.max(pct, 2)}%` }}
                  />
                </span>
                <span className="text-right text-sm tabular-nums text-slate">{pct}%</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const DOT: Record<Tip["level"], string> = { good: "bg-leaf", tip: "bg-haldi", warn: "bg-sindoor" };

/** Coaching tips. A tip about one finger carries that finger's colour, matching the drawing. */
export function TipList({ tips }: { tips: Tip[] }) {
  return (
    <ul className="space-y-2">
      {tips.map((t) => {
        const f = t.finger !== undefined ? FINGER_STYLES[t.finger] : null;
        return (
          <li key={t.text} className="flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3 text-neel">
            {f ? (
              <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-mist py-0.5 pl-2 pr-2.5 text-sm font-semibold text-neel">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: f.color }} aria-hidden="true" />
                {f.name}
              </span>
            ) : (
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[t.level]}`} aria-hidden="true" />
            )}
            <span>{t.text}</span>
          </li>
        );
      })}
    </ul>
  );
}

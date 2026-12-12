import { PALM, type Hand } from "@/lib/features";
import { FINGER_STYLES } from "@/lib/fingers";

type Props = {
  hands: Hand[];
  /** Draw as seen in a mirror (matches the selfie camera view). */
  mirrored?: boolean;
  className?: string;
  title?: string;
  /** Fixed frame in hand units, so animations don't jump as the bounding box changes. */
  frame?: { cx: number; cy: number; size: number };
  /** Colour behind the drawing. Fingers are cut out of each other with it, so overlaps stay readable. */
  surface?: string;
  /** Finger to pick out (0 thumb .. 4 pinky); the others fade back. */
  focus?: number | null;
  strokeScale?: number;
  /** Also mark all 21 tracked points. */
  points?: boolean;
};

export function fitFrame(hands: Hand[], pad = 0.18) {
  const pts = hands.flat();
  if (pts.length === 0) return { cx: 0.5, cy: 0.5, size: 1 };
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const size = Math.max(maxX - minX, maxY - minY) * (1 + pad * 2);
  return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, size: Math.max(size, 0.05) };
}

const meanZ = (h: Hand, idx: number[]) => idx.reduce((s, i) => s + (h[i][2] ?? 0), 0) / idx.length;

/**
 * Draws MediaPipe hand landmarks as a hand: a soft palm and one coloured,
 * rounded stroke per finger. Fingers are drawn back to front using the
 * landmark depth, each with a thin cut-out edge, so a folded finger reads
 * as being in front of or behind its neighbour.
 */
export default function HandSkeleton({ hands, mirrored = true, className, title, frame, surface = "#ffffff", focus = null, strokeScale = 1, points = false }: Props) {
  const f = frame ?? fitFrame(hands);
  const S = 100;
  const tx = (x: number) => {
    const v = ((x - f.cx) / f.size) * S + S / 2;
    return mirrored ? S - v : v;
  };
  const ty = (y: number) => ((y - f.cy) / f.size) * S + S / 2;

  // Stroke width follows the size of the hand, measured in 3D (wrist to middle knuckle) so a
  // hand seen edge-on doesn't get thinner fingers. Both hands of a sign share one width.
  const reach = Math.max(0, ...hands.map((h) => Math.hypot(h[9][0] - h[0][0], h[9][1] - h[0][1], (h[9][2] ?? 0) - (h[0][2] ?? 0))));
  const w = Math.min(Math.max((reach / f.size) * S * 0.17, 1.6), 7) * strokeScale;
  const gap = Math.max(w * 0.3, 0.8);

  // Farther hands first (larger z is farther from the camera).
  const order = hands.map((h, k) => ({ h, k, z: meanZ(h, PALM) })).sort((a, b) => b.z - a.z);

  return (
    <svg viewBox={`0 0 ${S} ${S}`} className={className} role="img" aria-label={title ?? "Hand position"}>
      {title && <title>{title}</title>}
      {order.map(({ h, k }) => {
        const P = (i: number) => [tx(h[i][0]), ty(h[i][1])] as const;
        const pts = (idx: number[]) => idx.map((i) => P(i).join(",")).join(" ");
        const fingers = FINGER_STYLES.map((s, i) => ({ ...s, i, z: meanZ(h, s.chain) })).sort((a, b) => b.z - a.z);
        return (
          <g key={k} strokeLinecap="round" strokeLinejoin="round">
            <polygon points={pts(PALM)} fill={surface} stroke={surface} strokeWidth={w * 1.1 + gap * 2} />
            <polygon points={pts(PALM)} fill="#e1e4f1" stroke="#e1e4f1" strokeWidth={w * 1.1} />
            {fingers.map((fg) => {
              const dim = focus !== null && focus !== fg.i;
              return (
                <g key={fg.i} opacity={dim ? 0.22 : 1}>
                  <polyline points={pts(fg.chain)} fill="none" stroke={surface} strokeWidth={w + gap * 2} />
                  <polyline points={pts(fg.chain)} fill="none" stroke={fg.color} strokeWidth={w} />
                  {fg.chain.slice(1, 3).map((j) => {
                    const [x, y] = P(j);
                    return <circle key={j} cx={x} cy={y} r={w * 0.13} fill="#ffffff" fillOpacity={0.7} />;
                  })}
                </g>
              );
            })}
            {points &&
              h.map((_, i) => {
                const [x, y] = P(i);
                return <circle key={`p${i}`} cx={x} cy={y} r={Math.max(w * 0.22, 1)} fill="#1c2566" stroke="#ffffff" strokeWidth={Math.max(w * 0.1, 0.4)} />;
              })}
          </g>
        );
      })}
    </svg>
  );
}

/** Names each finger colour. Shown next to every large drawing, so colour is never the only cue. */
export function FingerLegend({ className = "", focus = null }: { className?: string; focus?: number | null }) {
  return (
    <ul className={`flex flex-wrap gap-x-2 gap-y-1.5 text-xs text-slate min-[400px]:gap-x-3 sm:gap-x-4 sm:text-sm ${className}`} aria-label="Finger colours">
      {FINGER_STYLES.map((s, i) => (
        <li key={s.name} className={`flex items-center gap-1 transition-opacity sm:gap-1.5 ${focus !== null && focus !== i ? "opacity-40" : ""}`}>
          <span className="h-1.5 w-3 rounded-full sm:w-4" style={{ background: s.color }} aria-hidden="true" />
          {s.name}
        </li>
      ))}
    </ul>
  );
}

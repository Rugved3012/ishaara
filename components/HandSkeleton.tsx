import { HAND_CONNECTIONS, PALM, type Hand } from "@/lib/features";

type Props = {
  hands: Hand[];
  /** Draw as seen in a mirror (matches the selfie camera view). */
  mirrored?: boolean;
  className?: string;
  title?: string;
  /** Fixed frame in hand units, so animations don't jump as the bounding box changes. */
  frame?: { cx: number; cy: number; size: number };
  tone?: "ink" | "light";
  strokeScale?: number;
};

const TIPS = new Set([4, 8, 12, 16, 20]);

export function fitFrame(hands: Hand[], pad = 0.18) {
  const pts = hands.flat();
  if (pts.length === 0) return { cx: 0.5, cy: 0.5, size: 1 };
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const size = Math.max(maxX - minX, maxY - minY) * (1 + pad * 2);
  return { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, size: Math.max(size, 0.05) };
}

/** Draws MediaPipe hand landmarks as a stylised hand: palm, bones and joints. */
export default function HandSkeleton({ hands, mirrored = true, className, title, frame, tone = "ink", strokeScale = 1 }: Props) {
  const f = frame ?? fitFrame(hands);
  const S = 100;
  const tx = (x: number) => {
    const v = ((x - f.cx) / f.size) * S + S / 2;
    return mirrored ? S - v : v;
  };
  const ty = (y: number) => ((y - f.cy) / f.size) * S + S / 2;
  const bone = tone === "ink" ? "#1c2566" : "#f4f5fa";
  const palmFill = tone === "ink" ? "rgba(242,179,0,0.16)" : "rgba(242,179,0,0.22)";
  const sw = 2.4 * strokeScale;

  return (
    <svg viewBox={`0 0 ${S} ${S}`} className={className} role="img" aria-label={title ?? "Hand position"}>
      {title && <title>{title}</title>}
      {hands.map((h, k) => (
        <g key={k}>
          <polygon points={PALM.map((i) => `${tx(h[i][0])},${ty(h[i][1])}`).join(" ")} fill={palmFill} stroke="none" />
          {HAND_CONNECTIONS.map(([a, b], i) => (
            <line key={i} x1={tx(h[a][0])} y1={ty(h[a][1])} x2={tx(h[b][0])} y2={ty(h[b][1])} stroke={bone} strokeWidth={sw} strokeLinecap="round" />
          ))}
          {h.map((p, i) => (
            <circle key={i} cx={tx(p[0])} cy={ty(p[1])} r={(TIPS.has(i) ? 2.6 : i === 0 ? 2.4 : 1.7) * strokeScale} fill="#f2b300" stroke={bone} strokeWidth={0.6 * strokeScale} />
          ))}
        </g>
      ))}
    </svg>
  );
}

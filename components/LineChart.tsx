"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

export type Series = { name: string; values: (number | null)[]; color: string };

type Props = {
  title: string;
  series: Series[];
  yMin: number;
  yMax: number;
  yTicks: number[];
  format: (v: number) => string;
  /** Total epochs planned, so a chart that fills in live keeps a steady x axis. */
  xCount?: number;
  xLabel?: string;
  height?: number;
};

// Chart palette, checked with the dataviz validator against white:
// indigo #4a57b0 and turmeric #d99a00 (turmeric is under 3:1, so lines carry end labels and a table view).
export const CHART = { s1: "#4a57b0", s2: "#d99a00", grid: "#e8eaf4", axis: "#d5d9e8", text: "#1c2566", muted: "#4b5272" };

const M = { top: 16, right: 56, bottom: 34, left: 48 };

/** Small line chart: hairline grid, 2px lines, end labels, crosshair tooltip, keyboard and table view. */
export default function LineChart({ title, series, yMin, yMax, yTicks, format, xCount, xLabel = "Epoch", height = 200 }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(520);
  const [hover, setHover] = useState<number | null>(null);
  const id = useId();

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = Math.max(xCount ?? 0, ...series.map((s) => s.values.length), 2);
  const last = Math.max(0, ...series.map((s) => s.values.length)) - 1;
  const iw = width - M.left - M.right;
  const ih = height - M.top - M.bottom;
  const x = (i: number) => M.left + (n === 1 ? 0 : (i / (n - 1)) * iw);
  const y = (v: number) => M.top + (1 - (Math.min(Math.max(v, yMin), yMax) - yMin) / (yMax - yMin)) * ih;
  const xTicks = niceXTicks(n);

  const path = (vals: (number | null)[]) => {
    let d = "";
    let pen = false;
    vals.forEach((v, i) => {
      if (v == null) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };

  const onMove = (e: PointerEvent<SVGRectElement>) => {
    if (last < 0) return;
    const box = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - box.left;
    const i = Math.round((px / box.width) * (n - 1));
    setHover(Math.min(Math.max(i, 0), last));
  };
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (last < 0) return;
    const cur = hover ?? last;
    if (e.key === "ArrowLeft") setHover(Math.max(0, cur - 1));
    else if (e.key === "ArrowRight") setHover(Math.min(last, cur + 1));
    else if (e.key === "Home") setHover(0);
    else if (e.key === "End") setHover(last);
    else if (e.key === "Escape") setHover(null);
    else return;
    e.preventDefault();
  };

  // End labels: one value per series, nudged apart only if they would overlap.
  const ends = series
    .map((s) => {
      let i = s.values.length - 1;
      while (i >= 0 && s.values[i] == null) i--;
      return i < 0 ? null : { s, i, v: s.values[i] as number, ly: y(s.values[i] as number) };
    })
    .filter((e): e is NonNullable<typeof e> => e !== null)
    .sort((a, b) => a.ly - b.ly);
  for (let k = 1; k < ends.length; k++) if (ends[k].ly - ends[k - 1].ly < 14) ends[k].ly = ends[k - 1].ly + 14;

  const tipLeft = hover != null && x(hover) > width * 0.6;

  return (
    <figure className="m-0">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="font-display text-lg font-semibold text-neel">{title}</span>
        {series.length > 1 && (
          <span className="flex flex-wrap gap-4 text-sm text-slate" aria-hidden="true">
            {series.map((s) => (
              <span key={s.name} className="inline-flex items-center gap-1.5">
                <span className="inline-block h-[2px] w-4 rounded" style={{ background: s.color }} />
                {s.name}
              </span>
            ))}
          </span>
        )}
      </figcaption>
      <div ref={wrap} className="relative mt-2">
        <svg
          width={width}
          height={height}
          className="block max-w-full touch-none select-none outline-offset-4"
          role="img"
          aria-label={`${title}. Use the arrow keys to read values by ${xLabel.toLowerCase()}.`}
          aria-describedby={`${id}-live`}
          tabIndex={0}
          onKeyDown={onKey}
          onFocus={() => last >= 0 && setHover(last)}
          onBlur={() => setHover(null)}
        >
          {yTicks.map((t) => (
            <g key={t}>
              <line x1={M.left} x2={width - M.right} y1={y(t)} y2={y(t)} stroke={t === yMin ? CHART.axis : CHART.grid} strokeWidth={1} shapeRendering="crispEdges" />
              <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={12} fill={CHART.muted} style={{ fontVariantNumeric: "tabular-nums" }}>
                {format(t)}
              </text>
            </g>
          ))}
          {xTicks.map((t) => (
            <text key={t} x={x(t)} y={height - M.bottom + 18} textAnchor="middle" fontSize={12} fill={CHART.muted} style={{ fontVariantNumeric: "tabular-nums" }}>
              {t + 1}
            </text>
          ))}
          <text x={width - M.right} y={height - 2} textAnchor="end" fontSize={12} fill={CHART.muted}>
            {xLabel}
          </text>

          {hover != null && <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={M.top + ih} stroke={CHART.muted} strokeWidth={1} shapeRendering="crispEdges" />}

          {series.map((s) => (
            <path key={s.name} d={path(s.values)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {ends.map((e) => (
            <g key={e.s.name}>
              <circle cx={x(e.i)} cy={y(e.v)} r={4} fill={e.s.color} stroke="#fff" strokeWidth={2} />
              <text x={x(e.i) + 9} y={e.ly} dy="0.32em" fontSize={12} fontWeight={600} fill={CHART.text} style={{ fontVariantNumeric: "tabular-nums" }}>
                {format(e.v)}
              </text>
            </g>
          ))}
          {hover != null &&
            series.map((s) => {
              const v = s.values[hover];
              return v == null ? null : <circle key={s.name} cx={x(hover)} cy={y(v)} r={4} fill={s.color} stroke="#fff" strokeWidth={2} />;
            })}

          <rect
            x={M.left - 8}
            y={M.top}
            width={iw + 16}
            height={ih}
            fill="transparent"
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={() => setHover(null)}
          />
        </svg>

        {hover != null && (
          <div
            className="pointer-events-none absolute top-2 z-10 min-w-[9rem] rounded-xl border border-line bg-white px-3 py-2 text-sm shadow-[0_4px_16px_rgba(28,37,102,0.12)]"
            style={tipLeft ? { right: width - x(hover) + 10 } : { left: x(hover) + 10 }}
          >
            <p className="text-slate">
              {xLabel} {hover + 1}
            </p>
            {series.map((s) => {
              const v = s.values[hover];
              return (
                <p key={s.name} className="flex items-center gap-2">
                  <span className="inline-block h-[2px] w-3 rounded" style={{ background: s.color }} aria-hidden="true" />
                  <span className="font-semibold tabular-nums text-neel">{v == null ? "–" : format(v)}</span>
                  {series.length > 1 && <span className="text-slate">{s.name}</span>}
                </p>
              );
            })}
          </div>
        )}
        <p id={`${id}-live`} className="sr-only" aria-live="polite">
          {hover != null ? `${xLabel} ${hover + 1}: ${series.map((s) => `${s.name} ${s.values[hover] == null ? "no value" : format(s.values[hover] as number)}`).join(", ")}` : ""}
        </p>
      </div>

      {last >= 0 && (
        <details className="mt-1 text-sm">
          <summary className="cursor-pointer text-slate hover:text-neel">Show as a table</summary>
          <div className="mt-2 max-h-56 overflow-auto rounded-xl border border-line bg-white">
            <table className="w-full text-left tabular-nums">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-line">
                  <th className="px-3 py-1.5 font-semibold">{xLabel}</th>
                  {series.map((s) => (
                    <th key={s.name} className="px-3 py-1.5 font-semibold">{s.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: last + 1 }, (_, i) => (
                  <tr key={i} className="border-b border-mist last:border-0">
                    <td className="px-3 py-1">{i + 1}</td>
                    {series.map((s) => (
                      <td key={s.name} className="px-3 py-1">{s.values[i] == null ? "–" : format(s.values[i] as number)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </figure>
  );
}

function niceXTicks(n: number) {
  const step = n <= 10 ? 1 : n <= 25 ? 5 : n <= 60 ? 10 : 20;
  const ticks: number[] = [0];
  for (let t = step - 1; t < n; t += step) if (t > 0) ticks.push(t);
  return ticks;
}

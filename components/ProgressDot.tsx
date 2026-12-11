"use client";

import { useProgress } from "@/lib/useProgress";

/** Small marker on a sign tile: grey once tried, green once you know it well. */
export default function ProgressDot({ id }: { id: string }) {
  const box = useProgress()[id]?.box ?? -1;
  if (box < 0) return null;
  const known = box >= 3;
  return (
    <span
      className={`absolute right-2 top-2 h-2.5 w-2.5 rounded-full ${known ? "bg-leaf" : "bg-line"}`}
      title={known ? "You know this one" : "Practised"}
      aria-label={known ? "You know this one" : "Practised"}
    />
  );
}

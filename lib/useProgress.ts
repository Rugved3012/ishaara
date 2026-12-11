"use client";

import { useSyncExternalStore } from "react";
import type { Progress } from "./progress";

const KEY = "ishaara.progress.v1";
let lastRaw: string | null = null;
let lastValue: Progress = {};
const EMPTY: Progress = {};

function subscribe(cb: () => void) {
  window.addEventListener("ishaara-progress", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("ishaara-progress", cb);
    window.removeEventListener("storage", cb);
  };
}

// useSyncExternalStore needs the same object back while nothing changed.
function snapshot(): Progress {
  const raw = localStorage.getItem(KEY);
  if (raw !== lastRaw) {
    lastRaw = raw;
    try {
      lastValue = raw ? (JSON.parse(raw) as Progress) : {};
    } catch {
      lastValue = {};
    }
  }
  return lastValue;
}

/** Practice history from this browser, kept in sync across tabs. Empty on the server. */
export function useProgress(): Progress {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}

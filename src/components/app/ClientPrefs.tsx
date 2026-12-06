"use client";

import { useEffect } from "react";

/* Device preferences (Settings → Preferences) live in this browser's
   storage. This applies the ones that change the whole page, on every
   page, and again whenever they're changed. */
export const PREF_KEYS = {
  reduceMotion: "nq:reduce-motion",
  textSize: "nq:text-size",
} as const;
export const PREFS_EVENT = "nq:prefs";

export function applyPrefs() {
  try {
    const html = document.documentElement;
    const motion = localStorage.getItem(PREF_KEYS.reduceMotion) === "1";
    const size = localStorage.getItem(PREF_KEYS.textSize);
    if (motion) html.dataset.reduceMotion = "1";
    else delete html.dataset.reduceMotion;
    if (size === "large") html.dataset.textSize = "large";
    else delete html.dataset.textSize;
  } catch {
    /* storage unavailable */
  }
}

export default function ClientPrefs() {
  useEffect(() => {
    applyPrefs();
    window.addEventListener(PREFS_EVENT, applyPrefs);
    window.addEventListener("storage", applyPrefs);
    return () => {
      window.removeEventListener(PREFS_EVENT, applyPrefs);
      window.removeEventListener("storage", applyPrefs);
    };
  }, []);
  return null;
}

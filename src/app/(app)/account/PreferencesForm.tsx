"use client";

import { useEffect, useState } from "react";
import { Accessibility, Bell, LogOut, Music, PanelLeftClose, Type, Volume2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PREF_KEYS, PREFS_EVENT } from "@/components/app/ClientPrefs";
import { CONFIRM_SIGNOUT_KEY } from "@/components/app/SignOutButton";
import { cn } from "@/lib/utils";

/* Settings that belong to this device (sound, motion, text size…).
   Saved instantly in the browser; no Save button needed. */
type Pref = {
  key: string;
  icon: LucideIcon;
  title: string;
  body: string;
  /* stored value when the switch is ON, and the default */
  on: string;
  off: string;
  defaultOn: boolean;
};

const PREFS: Pref[] = [
  { key: "nq:sound-muted", icon: Volume2, title: "Game sounds", body: "Countdown, correct and wrong answer sounds in games.", on: "0", off: "1", defaultOn: true },
  { key: "nq:music-off", icon: Music, title: "Game music", body: "A retro background tune in each game. Quieter while a question is open.", on: "0", off: "1", defaultOn: true },
  { key: PREF_KEYS.reduceMotion, icon: Accessibility, title: "Reduce motion", body: "Turn off animations and moving effects across the site.", on: "1", off: "0", defaultOn: false },
  { key: PREF_KEYS.textSize, icon: Type, title: "Larger text", body: "Make text and controls a little bigger everywhere.", on: "large", off: "normal", defaultOn: false },
  { key: "nq:sidebar-collapsed", icon: PanelLeftClose, title: "Compact sidebar", body: "Show the menu as icons only.", on: "1", off: "0", defaultOn: false },
  { key: CONFIRM_SIGNOUT_KEY, icon: LogOut, title: "Ask before signing out", body: "Show a confirmation when you press Sign out.", on: "1", off: "0", defaultOn: true },
  { key: "nq:quick-mission", icon: Bell, title: "Quick Mission countdown", body: "Start a module's game with a countdown after its last lesson.", on: "1", off: "0", defaultOn: true },
];

export default function PreferencesForm() {
  const [values, setValues] = useState<Record<string, boolean> | null>(null);

  useEffect(() => {
    const read: Record<string, boolean> = {};
    for (const p of PREFS) {
      let v: string | null = null;
      try {
        v = localStorage.getItem(p.key);
      } catch {
        /* ignore */
      }
      read[p.key] = v === null ? p.defaultOn : v === p.on;
    }
    setValues(read);
  }, []);

  const toggle = (p: Pref) => {
    const next = !(values?.[p.key] ?? p.defaultOn);
    try {
      localStorage.setItem(p.key, next ? p.on : p.off);
    } catch {
      /* ignore */
    }
    setValues((v) => ({ ...(v ?? {}), [p.key]: next }));
    window.dispatchEvent(new Event(PREFS_EVENT));
  };

  return (
    <ul className="divide-y divide-[var(--color-line)]">
      {PREFS.map((p) => {
        const on = values?.[p.key] ?? p.defaultOn;
        const Icon = p.icon;
        const id = `pref-${p.key.replace(/[^a-z]/gi, "")}`;
        return (
          <li key={p.key} className="flex items-center gap-4 px-5 py-4">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[rgba(255,255,255,.05)] text-[var(--color-muted)]">
              <Icon size={17} />
            </span>
            <div className="min-w-0 flex-1">
              <label htmlFor={id} className="font-medium">{p.title}</label>
              <p className="text-sm text-[var(--color-muted)]">{p.body}</p>
            </div>
            <button
              id={id}
              type="button"
              role="switch"
              aria-checked={on}
              disabled={values === null}
              onClick={() => toggle(p)}
              className={cn(
                "relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-40",
                on ? "bg-[var(--color-signal)]" : "bg-[rgba(255,255,255,.12)]"
              )}
            >
              <span
                className={cn(
                  "absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-[left]",
                  on ? "left-[22px]" : "left-0.5"
                )}
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

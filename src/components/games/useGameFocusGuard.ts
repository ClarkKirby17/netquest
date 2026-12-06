"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/* ══════════════════════════════════════════════════════════════
   useGameFocusGuard

   The one fullscreen + focus monitor for all five games.

   inactive ──start──▶ playing ──fullscreen exit──▶ fullscreen-lost
                          │                            │ (Return to Game)
                          │◀───────────────────────────┘
                          └──tab switch / Alt+Tab / minimise──▶ interrupted
                                      (also from fullscreen-lost)

   Rules
   • One callback per episode: once paused or interrupted, further
     events are ignored, so blur + visibilitychange + fullscreenchange
     from a single Alt+Tab produce ONE interruption.
   • Leaving fullscreen waits 400 ms before deciding: if focus is lost
     in that window it's a focus loss (Alt+Tab), not a fullscreen exit.
   • While we enter or leave fullscreen ourselves, events are ignored
     for a moment (browsers fire blur / fullscreenchange during the
     transition and permission notice).
   • No Fullscreen API (iPhone Safari) or fullscreen not required →
     "focus mode": only tab/app switches are watched.

   Browser events can't see everything the OS does. These are
   interruption signals, not proof of cheating, and nothing here
   fails a student.
   ══════════════════════════════════════════════════════════════ */

export type GuardState = "inactive" | "playing" | "fullscreen-lost" | "interrupted";
export type GuardKind = "fullscreen_exit" | "visibility_hidden" | "window_blur";

type FsDoc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };

export function fullscreenElement() {
  if (typeof document === "undefined") return null;
  const d = document as FsDoc;
  return d.fullscreenElement ?? d.webkitFullscreenElement ?? null;
}

export function fullscreenSupported() {
  if (typeof document === "undefined") return false;
  const d = document as FsDoc;
  const el = document.documentElement as FsEl;
  return Boolean((d.fullscreenEnabled ?? d.webkitFullscreenEnabled) && (el.requestFullscreen || el.webkitRequestFullscreen));
}

/** Request fullscreen on the whole page. Must run inside a click/tap/key handler. */
export async function requestPageFullscreen(): Promise<boolean> {
  if (fullscreenElement()) return true;
  const el = document.documentElement as FsEl;
  try {
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" });
    else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
    else return false;
  } catch {
    return false;
  }
  /* Some browsers resolve a tick before the element is set. */
  if (!fullscreenElement()) await new Promise((r) => setTimeout(r, 120));
  return Boolean(fullscreenElement());
}

export async function exitPageFullscreen() {
  const d = document as FsDoc;
  if (!fullscreenElement()) return;
  try {
    if (d.exitFullscreen) await d.exitFullscreen();
    else if (d.webkitExitFullscreen) await d.webkitExitFullscreen();
  } catch {
    /* already out */
  }
}

const QUIET_MS = 1200;
const FS_DECIDE_MS = 400;

export function useGameFocusGuard({
  active,
  requireFullscreen,
  onPause,
  onFullscreenBack,
}: {
  /* True only while a session is being played (not on intro/results). */
  active: boolean;
  requireFullscreen: boolean;
  onPause: (kind: GuardKind, state: "fullscreen-lost" | "interrupted") => void;
  /* Fullscreen came back by itself (e.g. F11) while in fullscreen-lost. */
  onFullscreenBack?: () => void;
}) {
  const [supported, setSupported] = useState(false);
  const [state, setStateRaw] = useState<GuardState>("inactive");
  const stateRef = useRef<GuardState>("inactive");
  const quietUntil = useRef(0);
  const fsTimer = useRef<number | undefined>(undefined);
  const cbs = useRef({ onPause, onFullscreenBack });
  cbs.current = { onPause, onFullscreenBack };

  useEffect(() => setSupported(fullscreenSupported()), []);
  const needsFullscreen = requireFullscreen && supported;

  const setState = useCallback((s: GuardState) => {
    stateRef.current = s;
    setStateRaw(s);
  }, []);

  /* Turn on / off with the session. */
  useEffect(() => {
    if (!active) setState("inactive");
    else if (stateRef.current === "inactive") setState("playing");
  }, [active, setState]);

  useEffect(() => {
    if (!active) return;

    const interrupt = (kind: GuardKind) => {
      if (Date.now() < quietUntil.current) return;
      const s = stateRef.current;
      if (s === "interrupted" || s === "inactive") return;
      window.clearTimeout(fsTimer.current);
      setState("interrupted");
      cbs.current.onPause(kind, "interrupted");
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") interrupt("visibility_hidden");
    };
    const onBlur = () => interrupt("window_blur");

    const onFsChange = () => {
      if (Date.now() < quietUntil.current) return;
      const inFs = Boolean(fullscreenElement());
      const s = stateRef.current;
      if (!inFs && needsFullscreen && s === "playing") {
        window.clearTimeout(fsTimer.current);
        fsTimer.current = window.setTimeout(() => {
          if (stateRef.current === "playing" && !fullscreenElement()) {
            setState("fullscreen-lost");
            cbs.current.onPause("fullscreen_exit", "fullscreen-lost");
          }
        }, FS_DECIDE_MS);
      } else if (inFs && s === "fullscreen-lost") {
        cbs.current.onFullscreenBack?.();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("webkitfullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("webkitfullscreenchange", onFsChange);
      window.clearTimeout(fsTimer.current);
    };
  }, [active, needsFullscreen, setState]);

  /** Enter fullscreen (inside a user gesture). True if in fullscreen, or not needed. */
  const enterFullscreen = useCallback(async () => {
    if (!needsFullscreen) return true;
    quietUntil.current = Date.now() + QUIET_MS;
    const ok = await requestPageFullscreen();
    quietUntil.current = Date.now() + 300; // let the transition's own events pass
    return ok;
  }, [needsFullscreen]);

  const exitFullscreen = useCallback(async () => {
    quietUntil.current = Date.now() + QUIET_MS;
    await exitPageFullscreen();
  }, []);

  return {
    state,
    supported,
    needsFullscreen,
    enterFullscreen,
    exitFullscreen,
    /* Caller decides the state after server confirmation (resume, restart, resumed session). */
    setGuardState: setState,
  };
}

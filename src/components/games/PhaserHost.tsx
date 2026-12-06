"use client";

import { useEffect, useRef, useState } from "react";
import type { BootConfig, GameBridge, GameModule, HostedGame } from "@/games/core/bridge";

/* ══════════════════════════════════════════════════════════════
   PHASER HOST

   Mounts exactly one Phaser.Game into a div and destroys it on
   unmount. Phaser (and the game's code) is imported inside the
   effect, so it never runs on the server and only loads in the
   browser that plays. React StrictMode mounts effects twice in
   development: the `cancelled` flag makes sure the first, discarded
   mount never creates a game, so there is never a duplicate canvas.

   To start a fresh game (restart, retry), give this a new `key`.
   ══════════════════════════════════════════════════════════════ */

export default function PhaserHost({
  load,
  bridge,
  config,
  onGame,
  onError,
}: {
  load: () => Promise<GameModule>;
  bridge: GameBridge;
  config: BootConfig;
  onGame: (game: HostedGame | null) => void;
  onError: (message: string) => void;
}) {
  const parent = useRef<HTMLDivElement>(null);
  /* Covers the canvas until the game's first scene says it's ready, so
     a slow connection shows "Loading game…" instead of a black box. */
  const [ready, setReady] = useState(false);
  useEffect(() => bridge.on("ready", () => setReady(true)), [bridge]);
  /* Read the latest callbacks without re-running the effect. */
  const cb = useRef({ onGame, onError });
  cb.current = { onGame, onError };

  useEffect(() => {
    let cancelled = false;
    let game: HostedGame | null = null;

    load()
      .then((mod) => {
        if (cancelled || !parent.current) return;
        game = mod.boot(parent.current, bridge, config);
        cb.current.onGame(game);
      })
      .catch((e) => {
        console.error("[phaser] failed to load", e);
        if (!cancelled) cb.current.onError("The game couldn't load. Check your connection and reload.");
      });

    return () => {
      cancelled = true;
      cb.current.onGame(null);
      if (game) {
        game.destroy(true);
        game = null;
      }
    };
    /* One game per mount; a new game means a new key. */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <>
      <div ref={parent} className="absolute inset-0 touch-none select-none" aria-label="Game area" />
      {!ready && (
        <div className="nq-game-loading" role="status">
          <div className="nq-game-loading-bar" />
          Loading game…
        </div>
      )}
    </>
  );
}

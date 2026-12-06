"use client";

import { useRef, useState } from "react";
import { Hand } from "lucide-react";
import type { GameBridge } from "@/games/core/bridge";

/* Virtual joystick (left) and Interact button (right) for touch screens.
   They write into the bridge; the scene reads it every frame. */
export default function TouchControls({ bridge, disabled }: { bridge: GameBridge; disabled: boolean }) {
  const base = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const R = 48;

  function move(e: React.PointerEvent) {
    const el = base.current;
    if (!el || pointer.current !== e.pointerId) return;
    const r = el.getBoundingClientRect();
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(dx, dy);
    if (len > R) {
      dx = (dx / len) * R;
      dy = (dy / len) * R;
    }
    setKnob({ x: dx, y: dy });
    bridge.input.x = dx / R;
    bridge.input.y = dy / R;
  }

  function end(e: React.PointerEvent) {
    if (pointer.current !== e.pointerId) return;
    pointer.current = null;
    setKnob({ x: 0, y: 0 });
    bridge.input.x = 0;
    bridge.input.y = 0;
  }

  return (
    <div className={"pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between p-5 " + (disabled ? "opacity-40" : "")}>
      <div
        ref={base}
        role="application"
        aria-label="Movement joystick"
        className="pointer-events-auto relative h-32 w-32 touch-none rounded-full border border-[var(--color-line)] bg-[rgba(15,24,38,.6)] backdrop-blur-sm"
        onPointerDown={(e) => {
          if (disabled) return;
          pointer.current = e.pointerId;
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <span
          className="absolute left-1/2 top-1/2 h-14 w-14 rounded-full border border-[rgba(0,245,160,.5)] bg-[rgba(0,245,160,.18)]"
          style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
        />
      </div>
      <button
        disabled={disabled}
        onPointerDown={(e) => {
          e.preventDefault();
          bridge.input.interact = true;
        }}
        className="pointer-events-auto flex h-20 w-20 touch-none flex-col items-center justify-center rounded-full border border-[rgba(0,245,160,.5)] bg-[rgba(0,245,160,.15)] text-[.7rem] font-semibold uppercase tracking-wider text-[var(--color-signal)] active:bg-[rgba(0,245,160,.3)]"
        aria-label="Interact"
      >
        <Hand size={22} aria-hidden />
        Interact
      </button>
    </div>
  );
}

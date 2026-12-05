"use client";

import { useRef, useState } from "react";
import type { InputState } from "@/game/input";

const R = 58; // joystick radius in px

/** Floating left-thumb joystick + right-side drag-to-look camera. Pure multi-touch pointer events. */
export default function TouchControls({ input }: { input: InputState }) {
  const [stick, setStick] = useState<{ bx: number; by: number; kx: number; ky: number } | null>(null);
  const rec = useRef<{ move?: { id: number; sx: number; sy: number }; look?: { id: number; x: number; y: number } }>({});

  const down = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    e.currentTarget.setPointerCapture(e.pointerId);
    if (x < r.width * 0.5) {
      if (!rec.current.move) {
        rec.current.move = { id: e.pointerId, sx: x, sy: y };
        setStick({ bx: x, by: y, kx: 0, ky: 0 });
      }
    } else if (!rec.current.look) {
      rec.current.look = { id: e.pointerId, x: e.clientX, y: e.clientY };
    }
  };

  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    const m = rec.current.move;
    if (m && m.id === e.pointerId) {
      const r = e.currentTarget.getBoundingClientRect();
      let dx = e.clientX - r.left - m.sx;
      let dy = e.clientY - r.top - m.sy;
      const len = Math.hypot(dx, dy);
      if (len > R) {
        dx = (dx / len) * R;
        dy = (dy / len) * R;
      }
      const nx = dx / R;
      const ny = -dy / R;
      const mag = Math.hypot(nx, ny);
      if (mag < 0.12) {
        input.moveX = 0;
        input.moveY = 0;
      } else {
        input.moveX = nx;
        input.moveY = ny;
      }
      setStick({ bx: m.sx, by: m.sy, kx: dx, ky: dy });
    }
    const l = rec.current.look;
    if (l && l.id === e.pointerId) {
      input.lookDX += e.clientX - l.x;
      input.lookDY += e.clientY - l.y;
      l.x = e.clientX;
      l.y = e.clientY;
    }
  };

  const up = (e: React.PointerEvent<HTMLDivElement>) => {
    if (rec.current.move?.id === e.pointerId) {
      rec.current.move = undefined;
      input.moveX = 0;
      input.moveY = 0;
      setStick(null);
    }
    if (rec.current.look?.id === e.pointerId) rec.current.look = undefined;
  };

  return (
    <div
      className="absolute inset-0 touch-none select-none"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* resting joystick hint */}
      {!stick && (
        <div
          className="pointer-events-none absolute grid h-[116px] w-[116px] place-items-center rounded-full border-2 border-white/20 bg-white/5"
          style={{ left: "max(22px, var(--safe-l))", bottom: "max(26px, var(--safe-b))" }}
        >
          <div className="h-12 w-12 rounded-full border border-white/30 bg-white/15" />
        </div>
      )}
      {stick && (
        <>
          <div className="pointer-events-none absolute h-[116px] w-[116px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-violet-300/50 bg-violet-500/10" style={{ left: stick.bx, top: stick.by }} />
          <div
            className="pointer-events-none absolute h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/60 bg-violet-400/50 shadow-[0_0_18px_rgba(167,139,250,0.8)]"
            style={{ left: stick.bx + stick.kx, top: stick.by + stick.ky }}
          />
        </>
      )}
    </div>
  );
}

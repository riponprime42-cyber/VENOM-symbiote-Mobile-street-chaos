"use client";

import { useState } from "react";
import type { InputState, ActionName } from "@/game/input";
import type { HudSnap } from "@/game/types";
import CoinChip from "./CoinChip";
import TouchControls from "./TouchControls";

function AbilityButton({
  label,
  icon,
  size,
  cd,
  disabled,
  style,
  onPress,
  accent = "#7c3aed",
  badge,
}: {
  label: string;
  icon: string;
  size: number;
  cd: number;
  disabled?: boolean;
  style: React.CSSProperties;
  onPress: () => void;
  accent?: string;
  badge?: string;
}) {
  return (
    <button
      aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onPress();
      }}
      onContextMenu={(e) => e.preventDefault()}
      className="pointer-events-auto absolute touch-none select-none overflow-hidden rounded-full border-2 text-center shadow-lg active:scale-90"
      style={{
        width: size,
        height: size,
        borderColor: disabled ? "rgba(255,255,255,0.15)" : accent,
        background: `radial-gradient(circle at 35% 30%, ${accent}66, rgba(8,4,16,0.85) 72%)`,
        opacity: disabled ? 0.45 : 1,
        boxShadow: disabled ? "none" : `0 0 16px ${accent}88`,
        ...style,
      }}
    >
      <span className="block text-[22px] leading-none" style={{ marginTop: size * 0.14 }}>{icon}</span>
      <span className="block text-[9px] font-black tracking-wider text-white/90" style={{ marginTop: 2 }}>{label}</span>
      {cd > 0.01 && <span className="absolute inset-x-0 bottom-0 bg-black/65" style={{ height: `${cd * 100}%` }} />}
      {badge && <span className="absolute right-1 top-1 rounded-full bg-rose-600 px-1.5 text-[10px] font-black">{badge}</span>}
    </button>
  );
}

export default function Hud({
  hud,
  input,
  coins,
  onTopUp,
  onPause,
}: {
  hud: HudSnap | null;
  input: InputState;
  coins: number;
  onTopUp: () => void;
  onPause: () => void;
}) {
  const [trackerOpen, setTrackerOpen] = useState(true);
  const press = (a: ActionName) => () => input.press(a);
  const venom = hud?.form === "venom";
  const hpPct = hud ? (hud.hp / hud.maxHp) * 100 : 100;

  return (
    <div className="absolute inset-0 z-10">
      <TouchControls input={input} />

      <div className="pointer-events-none absolute inset-0" style={{ padding: "max(8px, var(--safe-t)) max(10px, var(--safe-r)) max(8px, var(--safe-b)) max(10px, var(--safe-l))" }}>
        {/* top-left: health, wanted, mission */}
        <div className="absolute left-[max(10px,var(--safe-l))] top-[max(8px,var(--safe-t))] w-[min(52vw,250px)]">
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-violet-300/50 bg-black/60 text-base">{venom ? "👹" : "🧑"}</div>
            <div className="h-4 flex-1 overflow-hidden rounded-full border border-white/25 bg-black/60">
              <div className="h-full rounded-full bg-gradient-to-r from-rose-600 to-rose-400 transition-[width] duration-150" style={{ width: `${hpPct}%` }} />
            </div>
          </div>
          <div className={`mt-1.5 inline-flex items-center gap-0.5 rounded-full bg-black/55 px-2 py-0.5 ${hud?.siren ? "siren-anim" : ""}`}>
            {[1, 2, 3, 4, 5].map((i) => (
              <span key={i} className={`text-base leading-none ${hud && i <= hud.wanted ? "text-amber-300 drop-shadow-[0_0_6px_rgba(251,191,36,0.9)]" : "text-white/20"}`}>
                ★
              </span>
            ))}
          </div>

          {hud?.mission && (
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                setTrackerOpen((o) => !o);
              }}
              className="pointer-events-auto mt-2 block w-full rounded-xl border border-violet-400/40 bg-black/60 p-2 text-left backdrop-blur"
            >
              <div className="flex items-center justify-between text-[10px] font-black tracking-widest text-violet-300">
                <span>MISSION {hud.mission.index}/{hud.mission.total}</span>
                <span className="text-amber-300">🪙 {hud.mission.reward}</span>
              </div>
              <div className="text-sm font-bold leading-tight">{hud.mission.title}</div>
              {trackerOpen && (
                <>
                  <div className="mt-0.5 text-[10px] leading-snug text-white/60">{hud.mission.brief}</div>
                  <ul className="mt-1 space-y-0.5">
                    {hud.mission.objectives.map((o, i) => {
                      const done = o.progress >= o.target;
                      return (
                        <li key={i} className={`flex justify-between gap-2 text-[11px] ${done ? "text-emerald-300" : "text-white"}`}>
                          <span>{done ? "✔" : "◻"} {o.label}</span>
                          {o.target > 1 && <span className="font-bold tabular-nums">{o.progress}/{o.target}</span>}
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </button>
          )}
        </div>

        {/* top-right: coins, top-up, pause */}
        <div className="pointer-events-auto absolute right-[max(10px,var(--safe-r))] top-[max(8px,var(--safe-t))] flex items-center gap-2">
          <CoinChip coins={coins} onTopUp={onTopUp} compact />
          <button
            onClick={onPause}
            aria-label="Pause"
            className="grid h-11 w-11 place-items-center rounded-full border border-white/25 bg-black/60 text-lg font-black active:scale-90"
          >
            ❚❚
          </button>
        </div>

        {/* top-center: boss bar / objective arrow */}
        <div className="absolute left-1/2 top-[max(8px,var(--safe-t))] flex -translate-x-1/2 flex-col items-center gap-1.5">
          {hud?.boss && (
            <div className="w-[min(34vw,280px)]">
              <div className="mb-0.5 text-center font-display text-sm tracking-[0.25em] text-cyan-300">{hud.boss.name}</div>
              <div className="h-3.5 overflow-hidden rounded-full border border-cyan-300/60 bg-black/70">
                <div className="h-full bg-gradient-to-r from-cyan-500 to-rose-500 transition-[width] duration-150" style={{ width: `${(hud.boss.hp / hud.boss.max) * 100}%` }} />
              </div>
            </div>
          )}
          {hud?.arrow && (
            <div className="flex items-center gap-1.5 rounded-full border border-rose-400/50 bg-black/60 px-2.5 py-1 text-xs font-bold">
              <span className="inline-block text-base text-rose-400" style={{ transform: `rotate(${hud.arrow.deg}deg)` }}>▲</span>
              {hud.arrow.dist}m
            </div>
          )}
        </div>

        {/* bottom-right: ability buttons */}
        <div className="absolute bottom-[max(14px,var(--safe-b))] right-[max(12px,var(--safe-r))] h-[236px] w-[262px]">
          <AbilityButton label="CLAW" icon="🗡️" size={86} cd={hud?.cds.claw ?? 0} disabled={!venom} accent="#e11d48" style={{ right: 0, bottom: 0 }} onPress={press("claw")} badge={hud && hud.combo > 1 ? `x${hud.combo}` : undefined} />
          <AbilityButton label="LEAP" icon="🦘" size={70} cd={hud?.cds.leap ?? 0} disabled={!venom} accent="#22d3ee" style={{ right: 98, bottom: 2 }} onPress={press("leap")} />
          <AbilityButton label="LASH" icon="🕸️" size={70} cd={hud?.cds.lash ?? 0} disabled={!venom} accent="#a855f7" style={{ right: 88, bottom: 86 }} onPress={press("lash")} />
          <AbilityButton label="EAT" icon="👄" size={74} cd={hud?.cds.eat ?? 0} disabled={!venom} accent="#f97316" style={{ right: 4, bottom: 104 }} onPress={press("eat")} />
          <AbilityButton label={venom ? "HUMAN" : "VENOM"} icon="🧬" size={60} cd={hud?.cds.transform ?? 0} accent="#34d399" style={{ right: 176, bottom: 62 }} onPress={press("transform")} />
        </div>
      </div>
    </div>
  );
}

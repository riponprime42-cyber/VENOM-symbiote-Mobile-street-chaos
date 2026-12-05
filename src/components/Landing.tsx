"use client";

import { getSkin } from "@/game/catalog";
import type { Profile } from "@/game/economy";
import CoinChip from "./CoinChip";
import SkinPreview from "./SkinPreview";

export default function Landing({
  profile,
  onStart,
  onMarket,
  onTopUp,
}: {
  profile: Profile | null;
  onStart: () => void;
  onMarket: () => void;
  onTopUp: () => void;
}) {
  const skin = getSkin(profile?.equipped ?? "base");
  return (
    <main className="relative mx-auto flex min-h-[100dvh] w-full max-w-[560px] flex-col overflow-hidden bg-[#05030a]">
      {/* living symbiote background */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_30%,#2b0d55_0%,#0b0416_55%,#030108_100%)]" />
        <div className="goo-blob absolute -left-24 top-10 h-72 w-72 opacity-80" />
        <div className="goo-blob absolute -right-28 top-[38%] h-80 w-80 opacity-70" style={{ animationDelay: "-3s" }} />
        <div className="goo-blob absolute -bottom-24 left-6 h-64 w-64 opacity-80" style={{ animationDelay: "-6s" }} />
        <svg className="absolute inset-x-0 top-0 h-24 w-full" viewBox="0 0 400 100" preserveAspectRatio="none">
          <path d="M0 0H400V30C380 30 380 70 360 70C340 70 345 30 320 30C290 30 300 90 270 90C240 90 255 40 230 40C200 40 205 75 180 75C150 75 160 25 130 25C100 25 105 80 80 80C50 80 60 35 30 35C15 35 15 55 0 55Z" fill="#020006" />
        </svg>
      </div>

      {/* top bar */}
      <header className="safe-pad-t relative z-10 flex items-center justify-between px-4 pt-3">
        <div className="rounded-full border border-violet-400/30 bg-black/50 px-3 py-1.5 text-[11px] font-bold tracking-widest text-violet-200">YEAR 2026</div>
        <CoinChip coins={profile?.coins ?? 0} onTopUp={onTopUp} />
      </header>

      {/* 3D hero */}
      <section className="relative z-10 min-h-[200px] flex-1">
        <SkinPreview skin={skin} className="absolute inset-0" />
        <div className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-black/50 px-3 py-1 text-[11px] font-semibold tracking-wider text-violet-200/90">
          EQUIPPED · {skin.name.toUpperCase()}
        </div>
      </section>

      {/* title */}
      <section className="relative z-10 px-4 text-center">
        <h1 className="font-display leading-[0.95]" aria-label="VENOM SYMBIOTE: MOBILE STREET CHAOS 2">
          <span className="glitch block text-[clamp(2.1rem,10.5vw,3.4rem)] text-white">VENOM SYMBIOTE:</span>{" "}
          <span className="block bg-gradient-to-b from-rose-400 via-rose-600 to-violet-700 bg-clip-text text-[clamp(1.7rem,8.6vw,2.8rem)] text-transparent drop-shadow-[0_0_14px_rgba(225,29,72,0.6)]">
            MOBILE STREET CHAOS 2
          </span>
        </h1>
        <p className="mt-2 text-xs font-semibold uppercase tracking-[0.28em] text-violet-300/90">The street symbiote sequel · open-world rampage</p>
      </section>

      {/* actions */}
      <section className="relative z-10 px-4 pb-[max(18px,env(safe-area-inset-bottom))] pt-5">
        <button
          onClick={onStart}
          className="pulse-glow font-display relative min-h-[68px] w-full rounded-2xl bg-gradient-to-b from-rose-500 to-rose-800 text-3xl tracking-[0.2em] text-white active:scale-[0.97]"
        >
          START
        </button>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <button onClick={onMarket} className="min-h-[58px] rounded-2xl border border-violet-400/50 bg-violet-900/50 text-base font-bold tracking-wider backdrop-blur active:scale-95">
            🛒 MARKETPLACE
          </button>
          <button onClick={onTopUp} className="min-h-[58px] rounded-2xl border border-amber-300/60 bg-amber-400/15 text-base font-bold tracking-wider text-amber-200 backdrop-blur active:scale-95">
            🪙 COIN TOP-UP
          </button>
        </div>
        <p className="mt-3 text-center text-[11px] leading-snug text-white/45">
          Touch-only game · best in landscape · left thumb moves, right thumb fights
        </p>
      </section>
    </main>
  );
}

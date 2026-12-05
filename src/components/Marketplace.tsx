"use client";

import { useState } from "react";
import { SKINS, getSkin } from "@/game/catalog";
import type { ActionResult, Profile, ShopAction } from "@/game/economy";
import { audio } from "@/game/audio";
import CoinChip from "./CoinChip";
import SkinPreview from "./SkinPreview";

function Stat({ label, v, color }: { label: string; v: number; color: string }) {
  return (
    <div className="flex items-center gap-2 text-[11px]">
      <span className="w-12 font-bold tracking-wider text-white/60">{label}</span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full" style={{ width: `${v * 10}%`, background: color }} />
      </div>
    </div>
  );
}

export default function Marketplace({
  profile,
  dispatch,
  onBack,
  onTopUp,
}: {
  profile: Profile | null;
  dispatch: (a: ShopAction) => Promise<ActionResult>;
  onBack: () => void;
  onTopUp: () => void;
}) {
  const [selId, setSelId] = useState(profile?.equipped ?? "base");
  const [note, setNote] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const skin = getSkin(selId);
  const coins = profile?.coins ?? 0;
  const owned = profile?.owned ?? ["base"];
  const isOwned = owned.includes(skin.id);
  const equipped = profile?.equipped === skin.id;
  const missing = Math.max(0, skin.price - coins);

  const flash = (text: string, ok: boolean) => {
    setNote({ text, ok });
    setTimeout(() => setNote(null), 2400);
  };

  const act = async () => {
    if (busy) return;
    if (!isOwned && missing > 0) {
      onTopUp();
      return;
    }
    setBusy(true);
    const res = await dispatch(isOwned ? { type: "equip", skinId: skin.id } : { type: "buy", skinId: skin.id });
    setBusy(false);
    if (res.ok) {
      audio.sfx(isOwned ? "ui" : "coin");
      if (navigator.vibrate) navigator.vibrate(30);
    }
    flash(res.ok ? (res.message ?? "Done") : (res.error ?? "Failed"), res.ok);
  };

  return (
    <main className="relative mx-auto flex h-[100dvh] w-full max-w-[560px] flex-col overflow-hidden bg-gradient-to-b from-[#12062a] to-[#05030a]">
      <header className="safe-pad-t z-10 flex items-center justify-between px-3 pb-2">
        <button onClick={onBack} aria-label="Back" className="grid h-11 w-11 place-items-center rounded-full bg-white/10 text-xl active:scale-90">
          ←
        </button>
        <h1 className="font-display text-2xl tracking-widest text-violet-200">MARKETPLACE</h1>
        <CoinChip coins={coins} onTopUp={onTopUp} compact />
      </header>

      <button
        onClick={onTopUp}
        className="mx-3 mb-2 min-h-[42px] shrink-0 rounded-xl border border-amber-300/50 bg-amber-400/10 text-sm font-black tracking-widest text-amber-200 active:scale-[0.98]"
      >
        🪙 COIN TOP-UP · GET MORE COINS
      </button>

      {/* preview */}
      <section className="relative h-[34dvh] min-h-[200px] shrink-0">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_60%,rgba(124,58,237,0.35),transparent_70%)]" />
        <SkinPreview skin={skin} className="absolute inset-0" />
        <div className="absolute left-3 top-1 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-black tracking-widest text-rose-300">{skin.tagline}</div>
        {equipped && <div className="absolute right-3 top-1 rounded-full bg-emerald-500 px-2.5 py-1 text-[10px] font-black text-black">EQUIPPED</div>}
      </section>

      {/* info */}
      <section className="shrink-0 px-4">
        <div className="flex items-end justify-between">
          <h2 className="font-display text-xl leading-tight text-white">{skin.name}</h2>
          <span className={`text-sm font-black ${isOwned ? "text-emerald-300" : "text-amber-300"}`}>{isOwned ? "OWNED" : skin.price === 0 ? "FREE" : `🪙 ${skin.price.toLocaleString()}`}</span>
        </div>
        <p className="mb-2 text-xs text-violet-100/70">{skin.desc}</p>
        <div className="grid gap-1">
          <Stat label="POWER" v={skin.stats.power} color="#fb7185" />
          <Stat label="SPEED" v={skin.stats.speed} color="#fbbf24" />
          <Stat label="ARMOR" v={skin.stats.armor} color="#38bdf8" />
        </div>
      </section>

      {/* list */}
      <section className="mt-3 min-h-0 flex-1 overflow-y-auto px-3 pb-3" style={{ WebkitOverflowScrolling: "touch" }}>
        <div className="grid gap-2">
          {SKINS.map((s) => {
            const o = owned.includes(s.id);
            const active = s.id === selId;
            return (
              <button
                key={s.id}
                onClick={() => {
                  setSelId(s.id);
                  audio.sfx("ui");
                }}
                className={`flex min-h-[64px] items-center gap-3 rounded-2xl border-2 px-3 py-2 text-left transition active:scale-[0.98] ${
                  active ? "border-violet-400 bg-violet-500/15" : "border-white/10 bg-white/5"
                }`}
              >
                <span className="h-10 w-10 shrink-0 rounded-xl border border-white/20" style={{ background: `radial-gradient(circle at 30% 30%, #${s.accent.toString(16).padStart(6, "0")}, #${s.body.toString(16).padStart(6, "0")} 70%)` }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold">{s.name}</span>
                  <span className="block text-[10px] tracking-widest text-white/50">{s.tagline}</span>
                </span>
                <span className="shrink-0 text-right text-xs font-black">
                  {profile?.equipped === s.id ? <span className="text-emerald-300">EQUIPPED</span> : o ? <span className="text-emerald-300">OWNED</span> : s.price === 0 ? "FREE" : <span className="text-amber-300">🪙 {s.price.toLocaleString()}</span>}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* action bar */}
      <footer className="relative z-10 shrink-0 border-t border-white/10 bg-black/70 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        {note && (
          <div className={`absolute -top-11 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold ${note.ok ? "bg-emerald-500 text-black" : "bg-rose-600 text-white"}`}>{note.text}</div>
        )}
        <button
          onClick={act}
          disabled={equipped || busy}
          className={`min-h-[58px] w-full rounded-2xl text-lg font-black tracking-wider active:scale-95 disabled:opacity-60 ${
            equipped
              ? "bg-white/15 text-white/60"
              : isOwned
                ? "bg-gradient-to-b from-emerald-400 to-emerald-600 text-black"
                : missing > 0
                  ? "bg-gradient-to-b from-amber-300 to-amber-500 text-black"
                  : "pulse-glow bg-gradient-to-b from-rose-500 to-rose-800 text-white"
          }`}
        >
          {equipped ? "EQUIPPED" : isOwned ? "EQUIP" : missing > 0 ? `NEED ${missing.toLocaleString()} MORE · TOP UP 🪙` : `BUY · 🪙 ${skin.price.toLocaleString()}`}
        </button>
      </footer>
    </main>
  );
}

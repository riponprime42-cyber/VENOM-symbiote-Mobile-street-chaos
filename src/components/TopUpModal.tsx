"use client";

import { useState } from "react";
import { COIN_PACKS } from "@/game/catalog";
import type { ActionResult } from "@/game/economy";
import { audio } from "@/game/audio";

type Status = "idle" | "processing" | "done" | "error";

export default function TopUpModal({
  coins,
  onClose,
  onBuy,
}: {
  coins: number;
  onClose: () => void;
  onBuy: (packId: string) => Promise<ActionResult>;
}) {
  const [sel, setSel] = useState(COIN_PACKS[1].id);
  const [status, setStatus] = useState<Status>("idle");
  const [msg, setMsg] = useState("");
  const pack = COIN_PACKS.find((p) => p.id === sel)!;

  const pay = async () => {
    if (status === "processing") return;
    setStatus("processing");
    await new Promise((r) => setTimeout(r, 900));
    const res = await onBuy(sel);
    if (res.ok) {
      audio.sfx("coin");
      setMsg(res.message ?? "Coins added!");
      setStatus("done");
      if (navigator.vibrate) navigator.vibrate(40);
    } else {
      setMsg(res.error ?? "Payment failed");
      setStatus("error");
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/70 backdrop-blur-sm fade-in" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Coin Top-Up"
        onClick={(e) => e.stopPropagation()}
        className="sheet-up max-h-[92dvh] w-full max-w-[560px] overflow-y-auto rounded-t-3xl border-t border-violet-400/40 bg-gradient-to-b from-[#1a0b30] to-[#08040f] px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3"
      >
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-white/25" />
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="font-display text-2xl text-amber-300">COIN TOP-UP</h2>
            <p className="text-xs text-violet-200/70">Balance: 🪙 {coins.toLocaleString()}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full bg-white/10 text-xl active:scale-90">
            ✕
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {COIN_PACKS.map((p) => {
            const active = p.id === sel;
            return (
              <button
                key={p.id}
                onClick={() => {
                  setSel(p.id);
                  setStatus("idle");
                  audio.sfx("ui");
                }}
                className={`relative min-h-[104px] rounded-2xl border-2 p-3 text-left transition active:scale-95 ${
                  active ? "border-amber-300 bg-amber-300/10 shadow-[0_0_22px_rgba(251,191,36,0.35)]" : "border-white/10 bg-white/5"
                }`}
              >
                {p.tag && (
                  <span className="absolute -top-2 right-2 rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-black tracking-wider">{p.tag}</span>
                )}
                <div className="text-2xl">🪙</div>
                <div className="font-display text-2xl text-amber-200">{p.coins.toLocaleString()}</div>
                <div className="text-[11px] text-emerald-300">{p.bonus > 0 ? `+${p.bonus.toLocaleString()} BONUS` : "\u00A0"}</div>
                <div className="mt-1 text-sm font-bold">{p.price}</div>
              </button>
            );
          })}
        </div>

        <div className="mt-4 rounded-2xl border border-white/10 bg-black/40 p-3 text-sm">
          <div className="flex justify-between">
            <span className="text-violet-200/80">{pack.label}</span>
            <span className="font-bold">{pack.price}</span>
          </div>
          <div className="flex justify-between text-amber-200">
            <span>You receive</span>
            <span className="font-bold">🪙 {(pack.coins + pack.bonus).toLocaleString()}</span>
          </div>
          <p className="mt-2 text-[11px] leading-snug text-white/50">Demo checkout: no real payment is taken. Coins are added to your wallet instantly.</p>
        </div>

        {status === "done" && <div className="mt-3 rounded-xl bg-emerald-500/20 py-2 text-center font-bold text-emerald-300">✔ {msg}</div>}
        {status === "error" && <div className="mt-3 rounded-xl bg-rose-500/20 py-2 text-center font-bold text-rose-300">{msg}</div>}

        <div className="mt-3 flex gap-2.5">
          <button
            onClick={pay}
            disabled={status === "processing"}
            className="pulse-glow min-h-[56px] flex-1 rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 text-lg font-black text-black active:scale-95 disabled:opacity-70"
          >
            {status === "processing" ? "PROCESSING…" : `PAY ${pack.price}`}
          </button>
          {status === "done" && (
            <button onClick={onClose} className="min-h-[56px] rounded-2xl border border-white/20 bg-white/10 px-5 font-bold active:scale-95">
              DONE
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

export default function CoinChip({ coins, onTopUp, compact = false }: { coins: number; onTopUp: () => void; compact?: boolean }) {
  return (
    <div className="flex items-center rounded-full border border-amber-300/40 bg-black/60 backdrop-blur pl-2 pr-1 py-1 shadow-[0_0_14px_rgba(251,191,36,0.25)]">
      <span className="text-lg leading-none" aria-hidden>🪙</span>
      <span className={`mx-2 font-bold tabular-nums text-amber-200 ${compact ? "text-sm" : "text-base"}`} aria-label="Coin balance">
        {coins.toLocaleString()}
      </span>
      <button
        onClick={onTopUp}
        aria-label="Coin Top-Up"
        className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-b from-amber-300 to-amber-500 text-xl font-black text-black active:scale-90"
      >
        +
      </button>
    </div>
  );
}

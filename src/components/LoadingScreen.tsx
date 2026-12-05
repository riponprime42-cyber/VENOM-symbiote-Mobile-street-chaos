"use client";

import { useEffect, useState } from "react";

const TIPS = [
  "Drag the right side of the screen to rotate the camera.",
  "Push the left joystick further to run faster.",
  "TRANSFORM turns you into Venom. Abilities only work in Venom form.",
  "Tap CLAW three times for a heavy slam finisher.",
  "LEAP makes you invulnerable mid-dash. Dodge bullets and traffic!",
  "Consuming civilians heals you, but it raises your Wanted level.",
  "LASH pulls small targets in, or zips you to heavy ones like cars.",
  "Tap CLAW in mid-air for a ground-pound shockwave.",
  "Missions pay Coins. Spend them in the Marketplace on new Venom forms.",
  "Stay out of trouble and your Wanted stars slowly fade.",
];

const STATUS = [
  { at: 0, text: "Waking the symbiote…" },
  { at: 0.12, text: "Growing the city streets…" },
  { at: 0.3, text: "Building the 2026 crash site…" },
  { at: 0.48, text: "Charting deep space & the World of Venom…" },
  { at: 0.62, text: "Binding Venom & Venom 1 models…" },
  { at: 0.75, text: "Spawning pedestrians, traffic & police…" },
  { at: 0.9, text: "Compiling shaders…" },
  { at: 0.98, text: "Symbiote ready." },
];

export default function LoadingScreen({ progress, error, onBack }: { progress: number; error: string | null; onBack: () => void }) {
  const [tip, setTip] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTip((t) => (t + 1) % TIPS.length), 2600);
    return () => clearInterval(id);
  }, []);
  const pct = Math.round(progress * 100);
  const status = [...STATUS].reverse().find((s) => progress >= s.at)?.text ?? STATUS[0].text;

  return (
    <div className="absolute inset-0 z-[60] flex flex-col items-center justify-between overflow-hidden bg-[#05030a] px-6 py-[max(24px,env(safe-area-inset-top))]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_45%,#2b0d55_0%,#07030f_65%)]" />
      <div className="relative z-10 text-center">
        <div className="font-display text-xl tracking-[0.3em] text-violet-300">VENOM SYMBIOTE</div>
        <div className="font-display text-sm tracking-[0.25em] text-rose-400">MOBILE STREET CHAOS 2</div>
      </div>

      {/* animated symbiote */}
      <div className="relative z-10 grid h-[min(42vh,260px)] w-[min(70vw,260px)] place-items-center">
        <svg viewBox="-150 -150 300 300" className="absolute inset-0 h-full w-full overflow-visible">
          {Array.from({ length: 10 }).map((_, i) => (
            <g key={i} transform={`rotate(${i * 36})`}>
              <g style={{ animation: `sway ${2.2 + (i % 4) * 0.5}s ease-in-out ${-i * 0.3}s infinite`, transformOrigin: "0px 0px" }}>
                <path d="M0 -40 C 14 -70, -14 -100, 6 -135" stroke="#6d28d9" strokeWidth={9 - (i % 3)} fill="none" strokeLinecap="round" />
                <path d="M0 -40 C 14 -70, -14 -100, 6 -135" stroke="#0a0412" strokeWidth={5 - (i % 3) * 0.6} fill="none" strokeLinecap="round" />
              </g>
            </g>
          ))}
        </svg>
        <div className="goo-blob relative grid h-32 w-32 place-items-center border border-violet-500/40 shadow-[0_0_50px_rgba(124,58,237,0.7)]">
          <div className="flex gap-3">
            <span className="h-3 w-9 -rotate-[22deg] rounded-full bg-white shadow-[0_0_14px_#fff]" />
            <span className="h-3 w-9 rotate-[22deg] rounded-full bg-white shadow-[0_0_14px_#fff]" />
          </div>
        </div>
      </div>

      <div className="relative z-10 w-full max-w-[460px]">
        {error ? (
          <div className="rounded-2xl border border-rose-500/50 bg-rose-950/60 p-4 text-center">
            <p className="font-bold text-rose-300">Could not start the 3D engine</p>
            <p className="mt-1 text-xs text-white/60">{error}. Your device may not support WebGL.</p>
            <button onClick={onBack} className="mt-3 min-h-[48px] rounded-xl bg-white/10 px-6 font-bold active:scale-95">BACK</button>
          </div>
        ) : (
          <>
            <div className="mb-1.5 flex items-end justify-between">
              <span className="text-xs font-semibold text-violet-200/80">{status}</span>
              <span className="font-display text-3xl tabular-nums text-white">{pct}%</span>
            </div>
            <div className="h-4 overflow-hidden rounded-full border border-violet-400/40 bg-black/70">
              <div className="progress-shimmer h-full rounded-full transition-[width] duration-100" style={{ width: `${pct}%` }} />
            </div>
            <div key={tip} className="fade-in mt-5 min-h-[56px] rounded-2xl border border-white/10 bg-white/5 p-3 text-center text-sm text-violet-100/90">
              <span className="mr-1 text-[10px] font-black tracking-widest text-amber-300">TIP</span>
              {TIPS[tip]}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

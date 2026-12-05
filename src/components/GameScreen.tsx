"use client";

import { useEffect, useRef, useState } from "react";
import { audio } from "@/game/audio";
import { GameEngine } from "@/game/engine";
import type { ActionResult, Profile, ShopAction } from "@/game/economy";
import type { CardInfo, HudSnap, Subtitle } from "@/game/types";
import Hud from "./Hud";
import LoadingScreen from "./LoadingScreen";

const MIN_LOAD_SECONDS = 5.2;

export default function GameScreen({
  profile,
  dispatch,
  topUpOpen,
  onTopUp,
  onExit,
}: {
  profile: Profile;
  dispatch: (a: ShopAction) => Promise<ActionResult>;
  topUpOpen: boolean;
  onTopUp: () => void;
  onExit: () => void;
}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const fadeRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const dispatchRef = useRef(dispatch);
  const skinRef = useRef(profile.equipped);
  dispatchRef.current = dispatch;

  const [progress, setProgress] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hud, setHud] = useState<HudSnap | null>(null);
  const [sub, setSub] = useState<Subtitle | null>(null);
  const [card, setCard] = useState<CardInfo | null>(null);
  const [cut, setCut] = useState<{ active: boolean; skippable: boolean }>({ active: false, skippable: false });
  const [toast, setToast] = useState<{ msg: string; id: number } | null>(null);
  const [banner, setBanner] = useState<{ title: string; amount: number } | null>(null);
  const [ending, setEnding] = useState(false);
  const [menu, setMenu] = useState(false);
  const [muted, setMuted] = useState(false);
  const [portrait, setPortrait] = useState(false);
  const [engineReady, setEngineReady] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bannerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    const engine = new GameEngine({
      container: mountRef.current!,
      fadeEl: fadeRef.current!,
      flashEl: flashRef.current!,
      skinId: skinRef.current,
      cb: {
        onHud: setHud,
        onSubtitle: setSub,
        onCard: setCard,
        onCutscene: (active, skippable) => setCut({ active, skippable }),
        onToast: (msg) => {
          setToast({ msg, id: Date.now() });
          if (toastTimer.current) clearTimeout(toastTimer.current);
          toastTimer.current = setTimeout(() => setToast(null), 2600);
        },
        onMissionDone: async (m) => {
          const res = await dispatchRef.current({ type: "reward", missionId: m.id });
          audio.sfx("coin");
          setBanner({ title: m.title, amount: res.amount ?? m.reward });
          if (bannerTimer.current) clearTimeout(bannerTimer.current);
          bannerTimer.current = setTimeout(() => setBanner(null), 4200);
        },
        onEnding: () => setEnding(true),
      },
    });
    engineRef.current = engine;
    const t0 = performance.now();
    let real = 0;
    let finished = false;
    const iv = setInterval(() => {
      const elapsed = (performance.now() - t0) / 1000;
      const shown = Math.min(real, Math.min(1, elapsed / MIN_LOAD_SECONDS));
      setProgress(shown);
      if (real >= 1 && elapsed >= MIN_LOAD_SECONDS && !finished) {
        finished = true;
        setProgress(1);
        setTimeout(() => {
          if (cancelled) return;
          setLoading(false);
          setEngineReady(true);
          engine.startIntro();
        }, 450);
      }
    }, 50);
    engine
      .init((p) => {
        real = p;
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      cancelled = true;
      clearInterval(iv);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      if (bannerTimer.current) clearTimeout(bannerTimer.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setPaused(menu || topUpOpen);
  }, [menu, topUpOpen]);

  useEffect(() => {
    const check = () => setPortrait(window.innerHeight > window.innerWidth);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const inGame = !loading && !cut.active && !ending && engineReady;

  return (
    <div className="fixed inset-0 z-40 touch-none overflow-hidden bg-black">
      <div ref={mountRef} className="absolute inset-0" />
      <div ref={fadeRef} className="pointer-events-none absolute inset-0 z-20 bg-black" style={{ opacity: 1 }} />
      <div ref={flashRef} className="pointer-events-none absolute inset-0 z-20 bg-white" style={{ opacity: 0 }} />

      {/* gameplay HUD + touch controls */}
      {inGame && engineRef.current && (
        <Hud hud={hud} input={engineRef.current.input} coins={profile.coins} onTopUp={onTopUp} onPause={() => setMenu(true)} />
      )}

      {/* cutscene layer */}
      {cut.active && !ending && (
        <div className="pointer-events-none absolute inset-0 z-30">
          <div className="absolute inset-x-0 top-0 h-[7dvh] bg-black" />
          <div className="absolute inset-x-0 bottom-0 h-[7dvh] bg-black" />
          {cut.skippable && (
            <button
              onClick={() => engineRef.current?.skipCut()}
              className="pointer-events-auto absolute right-[max(12px,env(safe-area-inset-right))] top-[max(12px,env(safe-area-inset-top))] z-10 min-h-[44px] rounded-full border border-white/40 bg-black/60 px-5 text-sm font-black tracking-widest active:scale-90"
            >
              SKIP ▶▶
            </button>
          )}
          {sub && (
            <div className="absolute inset-x-0 bottom-[calc(7dvh+10px)] flex justify-center px-4 fade-in">
              <div className="max-w-[640px] rounded-2xl border border-white/15 bg-black/70 px-4 py-2.5 text-center backdrop-blur">
                <div className="text-[10px] font-black tracking-[0.25em] text-rose-400">{sub.speaker}</div>
                <div className="text-[15px] font-semibold leading-snug text-white sm:text-base">{sub.text}</div>
                {sub.bn && <div className="mt-0.5 text-[14px] leading-snug text-amber-200">{sub.bn}</div>}
              </div>
            </div>
          )}
        </div>
      )}

      {/* title cards (YEAR 2026, BACK HOME, WORLD OF VENOM, THE NOT END) */}
      {card && !ending && (
        <div key={card.title} className="pointer-events-none absolute inset-0 z-30 grid place-items-center px-4 text-center">
          <div className="card-in">
            <div className={`font-display tracking-[0.08em] text-white drop-shadow-[0_0_24px_rgba(168,85,247,0.9)] ${card.big ? "text-[clamp(2.4rem,11vw,5rem)]" : "text-3xl"}`}>{card.title}</div>
            {card.sub && <div className="mt-2 text-sm font-semibold tracking-[0.3em] text-violet-200 sm:text-base">{card.sub}</div>}
          </div>
        </div>
      )}

      {/* toast */}
      {toast && inGame && (
        <div key={toast.id} className="fade-in pointer-events-none absolute left-1/2 top-[22%] z-30 max-w-[80vw] -translate-x-1/2 rounded-full border border-white/20 bg-black/70 px-4 py-2 text-center text-sm font-bold backdrop-blur">
          {toast.msg}
        </div>
      )}

      {/* mission complete banner */}
      {banner && (
        <div
          className="pointer-events-none absolute left-1/2 top-[max(14px,env(safe-area-inset-top))] z-[70] w-[min(88vw,380px)] rounded-2xl border-2 border-amber-300 bg-gradient-to-b from-[#3b2a05] to-[#150d02] p-3 text-center shadow-[0_0_30px_rgba(251,191,36,0.6)]"
          style={{ animation: "slide-down 0.45s ease-out both" }}
        >
          <div className="text-[10px] font-black tracking-[0.3em] text-amber-300">MISSION COMPLETE</div>
          <div className="font-display text-xl text-white">{banner.title}</div>
          <div className="text-lg font-black text-amber-300">🪙 +{banner.amount} COINS</div>
        </div>
      )}

      {/* portrait advisory */}
      {portrait && inGame && (
        <button
          onClick={() => setPortrait(false)}
          className="absolute bottom-[40%] left-1/2 z-30 -translate-x-1/2 rounded-2xl border border-white/20 bg-black/75 px-4 py-2 text-center text-xs font-bold backdrop-blur"
        >
          📱 Rotate to landscape for the best view (tap to hide)
        </button>
      )}

      {/* pause menu */}
      {menu && (
        <div className="absolute inset-0 z-[80] grid place-items-center bg-black/75 px-6 backdrop-blur-sm">
          <div className="w-full max-w-[360px] rounded-3xl border border-violet-400/40 bg-[#0d0618] p-5">
            <h2 className="mb-4 text-center font-display text-3xl tracking-widest text-violet-200">PAUSED</h2>
            <div className="grid gap-3">
              <button onClick={() => setMenu(false)} className="min-h-[56px] rounded-2xl bg-gradient-to-b from-rose-500 to-rose-800 text-lg font-black active:scale-95">RESUME</button>
              <button
                onClick={() => {
                  setMenu(false);
                  onTopUp();
                }}
                className="min-h-[56px] rounded-2xl border border-amber-300/60 bg-amber-400/15 text-lg font-bold text-amber-200 active:scale-95"
              >
                🪙 COIN TOP-UP
              </button>
              <button
                onClick={() => {
                  audio.setMuted(!muted);
                  setMuted(!muted);
                }}
                className="min-h-[52px] rounded-2xl bg-white/10 font-bold active:scale-95"
              >
                {muted ? "🔇 SOUND OFF" : "🔊 SOUND ON"}
              </button>
              <button onClick={onExit} className="min-h-[52px] rounded-2xl bg-white/10 font-bold text-white/80 active:scale-95">QUIT TO MENU</button>
            </div>
          </div>
        </div>
      )}

      {/* ending: THE NOT END */}
      {ending && (
        <div className="absolute inset-0 z-[65] flex flex-col items-center justify-center bg-black px-6 text-center fade-in">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_50%,rgba(124,58,237,0.25),transparent_65%)]" />
          <h1 className="glitch card-in font-display relative text-[clamp(3rem,16vw,7rem)] leading-none text-white">THE NOT END</h1>
          <p className="relative mt-4 text-sm font-semibold tracking-[0.2em] text-violet-300">KNULL IS WAITING…</p>
          <p className="relative mt-1 text-sm text-amber-200">এটা তো শুরু হইছে, এখনো শেষ হয় নাই</p>
          <p className="relative mt-6 text-xs text-white/50">Thanks for playing · Street Chaos 2</p>
          <button onClick={onExit} className="pulse-glow relative mt-8 min-h-[58px] w-full max-w-[300px] rounded-2xl bg-gradient-to-b from-rose-500 to-rose-800 text-lg font-black tracking-widest active:scale-95">
            MAIN MENU
          </button>
        </div>
      )}

      {loading && <LoadingScreen progress={progress} error={error} onBack={onExit} />}
    </div>
  );
}

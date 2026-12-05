"use client";

import { useState } from "react";
import { audio } from "@/game/audio";
import { useProfile } from "@/hooks/useProfile";
import GameScreen from "./GameScreen";
import Landing from "./Landing";
import Marketplace from "./Marketplace";
import TopUpModal from "./TopUpModal";

type Screen = "landing" | "market" | "game";
type OrientationApi = { lock?: (o: string) => Promise<void>; unlock?: () => void };

export default function GameApp() {
  const { profile, dispatch } = useProfile();
  const [screen, setScreen] = useState<Screen>("landing");
  const [run, setRun] = useState(0);
  const [topUp, setTopUp] = useState(false);

  const start = () => {
    if (!profile) return;
    audio.init();
    audio.sfx("ui");
    try {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } catch {
      /* not supported (iOS Safari) */
    }
    try {
      const o = window.screen.orientation as unknown as OrientationApi;
      void o.lock?.("landscape")?.catch(() => {});
    } catch {
      /* ignore */
    }
    setRun((r) => r + 1);
    setScreen("game");
  };

  const exitGame = () => {
    try {
      const o = window.screen.orientation as unknown as OrientationApi;
      o.unlock?.();
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    } catch {
      /* ignore */
    }
    setTopUp(false);
    setScreen("landing");
  };

  return (
    <>
      {screen === "landing" && (
        <Landing
          profile={profile}
          onStart={start}
          onMarket={() => {
            audio.init();
            audio.sfx("ui");
            setScreen("market");
          }}
          onTopUp={() => {
            audio.init();
            setTopUp(true);
          }}
        />
      )}
      {screen === "market" && <Marketplace profile={profile} dispatch={dispatch} onBack={() => setScreen("landing")} onTopUp={() => setTopUp(true)} />}
      {screen === "game" && profile && (
        <GameScreen key={run} profile={profile} dispatch={dispatch} topUpOpen={topUp} onTopUp={() => setTopUp(true)} onExit={exitGame} />
      )}
      {topUp && profile && (
        <TopUpModal coins={profile.coins} onClose={() => setTopUp(false)} onBuy={(packId) => dispatch({ type: "topup", packId })} />
      )}
    </>
  );
}

/** Shared types between the game engine and the React UI. */

export interface Subtitle {
  speaker: string;
  text: string;
  /** Optional Bangla translation line. */
  bn?: string;
}

export interface CardInfo {
  title: string;
  sub?: string;
  big?: boolean;
}

export interface CooldownSnap {
  eat: number;
  lash: number;
  leap: number;
  claw: number;
  transform: number;
}

export interface MissionObjectiveSnap {
  label: string;
  progress: number;
  target: number;
}

export interface MissionSnap {
  index: number;
  total: number;
  id: string;
  title: string;
  brief: string;
  reward: number;
  objectives: MissionObjectiveSnap[];
}

export interface HudSnap {
  mode: "home" | "city" | "boss";
  form: "human" | "venom";
  hp: number;
  maxHp: number;
  wanted: number;
  /** Cooldown fraction remaining per ability (0 = ready, 1 = just used). */
  cds: CooldownSnap;
  mission: MissionSnap | null;
  boss: { hp: number; max: number; name: string } | null;
  /** Objective direction arrow, relative to the camera. */
  arrow: { dist: number; deg: number } | null;
  combo: number;
  eaten: number;
  prompt: string | null;
  siren: boolean;
}

export interface EngineCallbacks {
  onHud: (h: HudSnap) => void;
  onSubtitle: (s: Subtitle | null) => void;
  onCard: (c: CardInfo | null) => void;
  onCutscene: (active: boolean, skippable: boolean) => void;
  onToast: (msg: string) => void;
  onMissionDone: (m: { id: string; title: string; reward: number }) => void | Promise<void>;
  onEnding: () => void;
}

// Shared (client + server) game catalog: Venom skins, Coin packs and missions.

export interface SkinDef {
  id: string;
  name: string;
  price: number;
  tagline: string;
  desc: string;
  body: number;
  accent: number;
  eye: number;
  glow: number;
  scale: number;
  tendrils: number;
  emblem: boolean;
  armor: boolean;
  horns: boolean;
  spikes: boolean;
  build: number;
  stats: { power: number; speed: number; armor: number };
}

export const SKINS: SkinDef[] = [
  {
    id: "base",
    name: "Fresh Bond Venom",
    price: 0,
    tagline: "STARTER FORM",
    desc: "The raw symbiote, newly bonded. Unrefined, hungry and fast.",
    body: 0x07070b,
    accent: 0x6d28d9,
    eye: 0xffffff,
    glow: 0x6d28d9,
    scale: 1,
    tendrils: 3,
    emblem: false,
    armor: false,
    horns: false,
    spikes: false,
    build: 1,
    stats: { power: 5, speed: 6, armor: 4 },
  },
  {
    id: "classic",
    name: "Classic Symbiote Venom",
    price: 250,
    tagline: "THE ICON",
    desc: "Jet-black body, white spider emblem and a mouthful of fangs.",
    body: 0x050507,
    accent: 0xffffff,
    eye: 0xffffff,
    glow: 0xdddddd,
    scale: 1.05,
    tendrils: 4,
    emblem: true,
    armor: false,
    horns: false,
    spikes: false,
    build: 1.08,
    stats: { power: 6, speed: 6, armor: 5 },
  },
  {
    id: "street",
    name: "Street Predator Venom",
    price: 500,
    tagline: "BUILT FOR THE ALLEYS",
    desc: "Lean, fast and toxic. Neon-orange veins light up the night.",
    body: 0x14110f,
    accent: 0xff7a00,
    eye: 0xffa733,
    glow: 0xff7a00,
    scale: 1,
    tendrils: 5,
    emblem: false,
    armor: false,
    horns: false,
    spikes: true,
    build: 0.92,
    stats: { power: 6, speed: 9, armor: 4 },
  },
  {
    id: "crimson",
    name: "Crimson Carnage-Style Symbiote",
    price: 850,
    tagline: "RED RAMPAGE",
    desc: "Blood-red chaos. Spiked, savage, and impossible to ignore.",
    body: 0x3a0309,
    accent: 0xff1133,
    eye: 0xff2244,
    glow: 0xff1133,
    scale: 1.08,
    tendrils: 6,
    emblem: false,
    armor: false,
    horns: true,
    spikes: true,
    build: 1.02,
    stats: { power: 8, speed: 7, armor: 5 },
  },
  {
    id: "riot",
    name: "Riot Heavy Symbiote",
    price: 1200,
    tagline: "WALKING TANK",
    desc: "Armor-plated symbiote bulk. Slower, but police rounds just bounce.",
    body: 0x10131a,
    accent: 0x38bdf8,
    eye: 0x7dd3fc,
    glow: 0x38bdf8,
    scale: 1.2,
    tendrils: 4,
    emblem: false,
    armor: true,
    horns: false,
    spikes: false,
    build: 1.3,
    stats: { power: 8, speed: 4, armor: 10 },
  },
  {
    id: "abyssal",
    name: "Knull-Touched Abyssal Venom",
    price: 2000,
    tagline: "GOD OF THE ABYSS",
    desc: "Touched by the dark god. Cosmic veins, a crown of horns, endless tendrils.",
    body: 0x03020a,
    accent: 0xa855f7,
    eye: 0xe9d5ff,
    glow: 0x9333ea,
    scale: 1.18,
    tendrils: 8,
    emblem: false,
    armor: false,
    horns: true,
    spikes: true,
    build: 1.12,
    stats: { power: 10, speed: 8, armor: 8 },
  },
];

export const START_COINS = 300;

export function getSkin(id: string): SkinDef {
  return SKINS.find((s) => s.id === id) ?? SKINS[0];
}

export interface CoinPack {
  id: string;
  coins: number;
  bonus: number;
  price: string;
  label: string;
  tag?: string;
}

export const COIN_PACKS: CoinPack[] = [
  { id: "p500", coins: 500, bonus: 0, price: "$0.99", label: "Pocket Stash" },
  { id: "p1200", coins: 1200, bonus: 100, price: "$1.99", label: "Street Bag", tag: "POPULAR" },
  { id: "p3000", coins: 3000, bonus: 400, price: "$3.99", label: "Symbiote Crate" },
  { id: "p7000", coins: 7000, bonus: 1200, price: "$7.99", label: "Chaos Chest", tag: "BEST VALUE" },
  { id: "p15000", coins: 15000, bonus: 3500, price: "$14.99", label: "Abyss Vault" },
];

export interface ObjectiveDef {
  key: string;
  label: string;
  target: number;
}

export interface MissionDef {
  id: string;
  title: string;
  brief: string;
  reward: number;
  objectives: ObjectiveDef[];
}

export const MISSIONS: MissionDef[] = [
  {
    id: "m1",
    title: "Awakening",
    brief: "Something is alive inside you. Step outside your house.",
    reward: 50,
    objectives: [{ key: "leaveHome", label: "Walk to the front door", target: 1 }],
  },
  {
    id: "m2",
    title: "Test the Symbiote",
    brief: "Transform and try out your new abilities.",
    reward: 100,
    objectives: [
      { key: "transform", label: "Tap TRANSFORM to become Venom", target: 1 },
      { key: "leap", label: "Use LEAP", target: 1 },
      { key: "lash", label: "Use tendril LASH", target: 1 },
      { key: "claw", label: "Land CLAW hits", target: 3 },
    ],
  },
  {
    id: "m3",
    title: "First Taste",
    brief: "The hunger is rising. Consume civilians as Venom.",
    reward: 150,
    objectives: [{ key: "eat", label: "Consume civilians", target: 3 }],
  },
  {
    id: "m4",
    title: "Heat Rising",
    brief: "Police are swarming. Take down their officers.",
    reward: 200,
    objectives: [{ key: "officers", label: "Take down police officers", target: 3 }],
  },
  {
    id: "m5",
    title: "Cruiser Crusher",
    brief: "Raise your wanted level and smash the cruisers.",
    reward: 250,
    objectives: [{ key: "cruisers", label: "Destroy police cruisers", target: 2 }],
  },
  {
    id: "m6",
    title: "Street Rampage",
    brief: "Total chaos. Eat and wreck everything on the road.",
    reward: 300,
    objectives: [
      { key: "eat", label: "Consume more civilians", target: 5 },
      { key: "cars", label: "Smash traffic cars", target: 3 },
    ],
  },
  {
    id: "m7",
    title: "Lose the Heat",
    brief: "Hit 3 stars, then vanish from the cops' radar.",
    reward: 250,
    objectives: [
      { key: "heat3", label: "Reach 3-star wanted level", target: 1 },
      { key: "loseHeat", label: "Lose the cops (0 stars)", target: 1 },
    ],
  },
  {
    id: "m8",
    title: "Venom 1",
    brief: "The original host is waiting in the plaza. Only one will walk away.",
    reward: 1000,
    objectives: [
      { key: "meetV1", label: "Reach the plaza marker", target: 1 },
      { key: "defeatV1", label: "Defeat Venom 1", target: 1 },
    ],
  },
];

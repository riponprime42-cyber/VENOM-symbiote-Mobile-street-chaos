import { COIN_PACKS, MISSIONS, SKINS, START_COINS } from "./catalog";

export interface Profile {
  id: string;
  coins: number;
  owned: string[];
  equipped: string;
  claimed: string[];
}

export type ShopAction =
  | { type: "buy"; skinId: string }
  | { type: "equip"; skinId: string }
  | { type: "topup"; packId: string }
  | { type: "reward"; missionId: string };

export interface ActionResult {
  ok: boolean;
  error?: string;
  message?: string;
  amount?: number;
  profile: Profile;
}

export function newProfile(id: string): Profile {
  return { id, coins: START_COINS, owned: ["base"], equipped: "base", claimed: [] };
}

/** Pure economy logic, shared by the API route (authoritative) and the offline fallback in the browser. */
export function applyAction(p: Profile, a: ShopAction): ActionResult {
  const profile: Profile = { ...p, owned: [...p.owned], claimed: [...p.claimed] };
  switch (a.type) {
    case "buy": {
      const skin = SKINS.find((s) => s.id === a.skinId);
      if (!skin) return { ok: false, error: "Unknown item", profile: p };
      if (profile.owned.includes(skin.id)) return { ok: false, error: "Already owned", profile: p };
      if (profile.coins < skin.price) {
        return { ok: false, error: `Need ${skin.price - profile.coins} more Coins`, profile: p };
      }
      profile.coins -= skin.price;
      profile.owned.push(skin.id);
      profile.equipped = skin.id;
      return { ok: true, message: `${skin.name} unlocked & equipped!`, amount: -skin.price, profile };
    }
    case "equip": {
      if (!profile.owned.includes(a.skinId)) return { ok: false, error: "Not owned yet", profile: p };
      profile.equipped = a.skinId;
      return { ok: true, message: "Equipped!", amount: 0, profile };
    }
    case "topup": {
      const pack = COIN_PACKS.find((x) => x.id === a.packId);
      if (!pack) return { ok: false, error: "Unknown coin pack", profile: p };
      const total = pack.coins + pack.bonus;
      profile.coins += total;
      return { ok: true, message: `+${total.toLocaleString()} Coins added!`, amount: total, profile };
    }
    case "reward": {
      const m = MISSIONS.find((x) => x.id === a.missionId);
      if (!m) return { ok: false, error: "Unknown mission", profile: p };
      const first = !profile.claimed.includes(m.id);
      const amount = first ? m.reward : Math.floor(m.reward * 0.3);
      if (first) profile.claimed.push(m.id);
      profile.coins += amount;
      return { ok: true, message: `+${amount} Coins`, amount, profile };
    }
  }
}

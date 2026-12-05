"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { applyAction, newProfile, type ActionResult, type Profile, type ShopAction } from "@/game/economy";

const ID_KEY = "vsmsc2-player-id";
const CACHE_KEY = "vsmsc2-profile";

function makeId(): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  } catch {
    /* insecure context */
  }
  return "p" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function getId(): string {
  try {
    let id = localStorage.getItem(ID_KEY);
    if (!id) {
      id = makeId();
      localStorage.setItem(ID_KEY, id);
    }
    return id;
  } catch {
    return makeId();
  }
}

function cache(p: Profile) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(p));
  } catch {
    /* ignore */
  }
}

/** Coin wallet + owned skins. Server (Postgres) is authoritative, with an offline fallback. */
export function useProfile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const ref = useRef<Profile | null>(null);

  const set = useCallback((p: Profile) => {
    ref.current = p;
    setProfile(p);
    cache(p);
  }, []);

  useEffect(() => {
    const id = getId();
    let cached: Profile | null = null;
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Profile;
        if (parsed.id === id) cached = parsed;
      }
    } catch {
      /* ignore */
    }
    if (cached) {
      ref.current = cached;
      setProfile(cached);
    }
    fetch(`/api/profile?id=${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: { profile: Profile }) => set(d.profile))
      .catch(() => {
        if (!cached) set(newProfile(id));
      });
  }, [set]);

  const dispatch = useCallback(
    async (action: ShopAction): Promise<ActionResult> => {
      const cur = ref.current ?? newProfile(getId());
      try {
        const r = await fetch("/api/profile", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: cur.id, action }),
        });
        if (!r.ok) throw new Error("bad");
        const res = (await r.json()) as ActionResult;
        if (res.ok) set(res.profile);
        return res;
      } catch {
        const res = applyAction(cur, action);
        if (res.ok) set(res.profile);
        return res;
      }
    },
    [set],
  );

  return { profile, dispatch };
}

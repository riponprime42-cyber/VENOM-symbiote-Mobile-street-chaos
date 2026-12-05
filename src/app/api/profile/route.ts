import { eq } from "drizzle-orm";
import { db } from "../../../../db";
import { ledger, players } from "../../../../db/schema";
import { applyAction, newProfile, type Profile, type ShopAction } from "@/game/economy";

export const dynamic = "force-dynamic";

const ID_RE = /^[A-Za-z0-9-]{6,64}$/;
const ACTION_TYPES = new Set(["buy", "equip", "topup", "reward"]);

type Row = typeof players.$inferSelect;

function toProfile(r: Row): Profile {
  return { id: r.id, coins: r.coins, owned: r.owned, equipped: r.equipped, claimed: r.claimed };
}

async function loadOrCreate(id: string): Promise<Profile> {
  const [row] = await db.select().from(players).where(eq(players.id, id)).limit(1);
  if (row) return toProfile(row);
  const fresh = newProfile(id);
  const [created] = await db.insert(players).values(fresh).onConflictDoNothing().returning();
  if (created) return toProfile(created);
  const [again] = await db.select().from(players).where(eq(players.id, id)).limit(1);
  return again ? toProfile(again) : fresh;
}

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!ID_RE.test(id)) return Response.json({ error: "Invalid player id" }, { status: 400 });
  try {
    return Response.json({ profile: await loadOrCreate(id) });
  } catch {
    return Response.json({ error: "Database unavailable" }, { status: 503 });
  }
}

export async function POST(req: Request) {
  let body: { id?: unknown; action?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const id = typeof body.id === "string" ? body.id : "";
  const action = body.action as ShopAction | undefined;
  if (!ID_RE.test(id)) return Response.json({ error: "Invalid player id" }, { status: 400 });
  if (!action || typeof action !== "object" || !ACTION_TYPES.has((action as { type?: string }).type ?? "")) {
    return Response.json({ error: "Invalid action" }, { status: 400 });
  }
  try {
    const current = await loadOrCreate(id);
    const res = applyAction(current, action);
    if (res.ok) {
      const p = res.profile;
      await db
        .update(players)
        .set({ coins: p.coins, owned: p.owned, equipped: p.equipped, claimed: p.claimed, updatedAt: new Date() })
        .where(eq(players.id, id));
      if (res.amount) {
        await db.insert(ledger).values({ playerId: id, kind: action.type, detail: JSON.stringify(action), amount: res.amount });
      }
    }
    return Response.json(res);
  } catch {
    return Response.json({ error: "Database unavailable" }, { status: 503 });
  }
}

import { integer, jsonb, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

/** One row per device/player. Stores the Coin wallet, owned Venom skins and mission reward claims. */
export const players = pgTable("players", {
  id: text("id").primaryKey(),
  coins: integer("coins").notNull().default(300),
  owned: jsonb("owned").$type<string[]>().notNull().default(["base"]),
  equipped: text("equipped").notNull().default("base"),
  claimed: jsonb("claimed").$type<string[]>().notNull().default([]),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

/** Every Coin movement (top-up, purchase, mission reward) is logged here. */
export const ledger = pgTable("ledger", {
  id: serial("id").primaryKey(),
  playerId: text("player_id").notNull(),
  kind: text("kind").notNull(),
  detail: text("detail").notNull(),
  amount: integer("amount").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

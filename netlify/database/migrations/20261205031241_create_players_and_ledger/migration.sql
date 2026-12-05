CREATE TABLE "ledger" (
	"id" serial PRIMARY KEY,
	"player_id" text NOT NULL,
	"kind" text NOT NULL,
	"detail" text NOT NULL,
	"amount" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "players" (
	"id" text PRIMARY KEY,
	"coins" integer DEFAULT 300 NOT NULL,
	"owned" jsonb DEFAULT '["base"]' NOT NULL,
	"equipped" text DEFAULT 'base' NOT NULL,
	"claimed" jsonb DEFAULT '[]' NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

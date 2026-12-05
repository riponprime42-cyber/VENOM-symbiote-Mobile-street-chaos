# VENOM SYMBIOTE: MOBILE STREET CHAOS 2

A touch-only 3D action / open-world game (Next.js App Router + three.js + Netlify Database (Postgres) via Drizzle).
Built for phones and tablets: virtual joystick, drag-to-look camera, right-thumb ability buttons, bottom-sheet modals.

## Run it
```bash
npm install
netlify dev                      # migrations in netlify/database/migrations are applied automatically
```
Open the URL on a phone (same Wi-Fi: `http://<computer-ip>:3000`). Landscape is recommended; the game requests fullscreen + landscape lock on START.

## Flow
Landing (START / MARKETPLACE / COIN TOP-UP, coin balance) -> Loading screen (real world build, 0-100%, tips)
-> Cutscene 1 "YEAR 2026" (pod descends, hero chases it, symbiote bonds, hero faints)
-> Home awakening -> open-world gameplay with 8 missions
-> Final mission: meet and fight Venom 1 -> final kill / absorb cutscene -> ending (space, World of Venom, Knull) -> "THE NOT END".

## Controls (touch)
- Left thumb: floating joystick. Right side of the screen: drag to rotate the camera.
- Buttons: VENOM/HUMAN (transform), EAT (consume civilians), LASH (tendril grapple), LEAP (dash, i-frames), CLAW (3-hit combo; tap in air = ground slam).
- Eating civilians and causing chaos raises the Wanted level -> police cruisers + officers appear.

## Architecture (`src/`)
- `app/api/profile/route.ts` - authoritative wallet API (buy / equip / top-up / mission reward) on Netlify Database; `app/api/health/route.ts` - DB health check. Schema lives in `/db/schema.ts` (`players`, `ledger`); after changing it run `npx drizzle-kit generate --name <change>`.
- `game/catalog.ts` - skins and prices (250 / 500 / 850 / 1200 / 2000), coin packs, missions. `game/economy.ts` - pure economy rules (shared by server + offline fallback).
- `game/engine.ts` - renderer, game loop, player, abilities, NPC / police / traffic AI, wanted system, missions, Venom 1 boss.
- `game/cutscenes.ts` - Cutscene Manager scripts: intro, wake, meet, kill, ending (timeline driven, skippable).
- `game/models/*` - procedural 3D models: Venom (6 variants), human player, Venom 1, Knull, symbiote blob, spaceship, NPC, police officer, police car, road cars, and the city / house / outskirts / space / World of Venom environments.
- `game/audio.ts` (WebAudio synth), `game/fx.ts` (particles, beams, shockwaves), `game/input.ts`.
- `components/*` - mobile UI: Landing, Marketplace, TopUpModal, LoadingScreen, GameScreen, Hud, TouchControls.

Top-up uses a demo checkout (no real payment).

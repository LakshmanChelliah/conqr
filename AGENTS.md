# Agent notes (Conqr / RiskWeb)

## Project rules
- Primary AI context: [`.cursor/rules/conqr.mdc`](.cursor/rules/conqr.mdc) (always applied).
- When editing `party/`: [`.cursor/rules/partykit-server.mdc`](.cursor/rules/partykit-server.mdc).
- Human-facing architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Run locally
- **Node 22.19+**. Install: `npm install`
- **Full dev** (Next + game server): `npm run dev` — app at [http://localhost:3000](http://localhost:3000)
- **Split terminals:** `npm run dev:next` and `npm run dev:party`

## Layout hints
- Game server (PartyServer on Cloudflare Workers): `party/`, `wrangler.jsonc`
- Realtime client wiring: e.g. `src/components/game-room-client.tsx` and partysocket usage
- Map/UI: `src/components/` (SVG map, battle UI)
- Unit tests: `tests/` · UI smoke scripts: `scripts/`

## Next.js
APIs and conventions may differ from older versions. For uncertain Next behavior, use the copy under `node_modules/next/dist/docs/` in this repo.

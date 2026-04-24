# Agent notes (Conqr / RiskWeb)

## Project rules
- Primary AI context: [`.cursor/rules/conqr.mdc`](.cursor/rules/conqr.mdc) (always applied).
- When editing `party/`: [`.cursor/rules/partykit-server.mdc`](.cursor/rules/partykit-server.mdc).

## Run locally
- **Node 20+**. Install: `npm install`
- **Full dev** (Next + PartyKit): `npm run dev` — app at [http://localhost:3000](http://localhost:3000)
- **Split terminals:** `npm run dev:next` and `npm run dev:party`

## Layout hints
- PartyKit entry and server logic: `party/`, `partykit.json`
- Realtime client wiring: e.g. `src/components/game-room-client.tsx` and partysocket usage
- Map/UI: `src/components/` (SVG map, battle UI)

## Next.js
APIs and conventions may differ from older versions. For uncertain Next behavior, use the copy under `node_modules/next/dist/docs/` in this repo.

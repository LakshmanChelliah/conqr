# Conqr

**Conqr** is a real-time, browser-based world-conquest strategy game for friends and groups. Share one room link, claim territories on an SVG map, and fight for the board with authoritative multiplayer sync — no installs, no accounts required to play.

**Live demo:** [https://conqr.net](https://conqr.net)

## Features

- Shareable rooms — copy the URL and everyone lands in the same lobby
- Classic 42-territory board with continent bonuses, cards, and optional secret missions
- Authoritative PartyKit server for turns, dice, and troop counts (cheat-resistant)
- AI opponents (Recruit / Veteran / General) plus quickmatch vs bots
- Mobile-first battle UI: pinch-zoom map, troop dialogs, turn guidance
- Field Ops theme with light/dark mode, emotes, reconnect grace, rematch

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | Next.js App Router, React 19, Tailwind CSS 4, Framer Motion |
| Map | `react-simple-maps` (SVG only) |
| Realtime | PartyKit + `partysocket` |
| Local UI state | Zustand (ephemeral only) |
| Tests | Vitest (engine / bots / cards / missions) |

## Architecture

```mermaid
flowchart LR
  UI["Next.js client<br/>src/"]
  PK["PartyKit room<br/>party/index.ts"]
  RE["Risk engine<br/>party/risk-engine.ts"]
  UI -->|"intents"| PK
  PK --> RE
  RE -->|"session"| PK
  PK -->|"snapshots"| UI
```

Clients send actions; the PartyKit room validates them, runs the pure risk engine, and broadcasts `RoomSnapshot`s. Dice and other randomness run only on the server. Deeper notes: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Project structure

```
conqr/
├── src/                 # Next.js app, UI, shared types & board data
│   ├── app/             # Routes (home, /game/[roomId])
│   ├── components/      # Lobby, map, HUD, mobile battle UI
│   ├── hooks/           # PartySocket, feel prefs, emote feed
│   ├── lib/             # Client helpers (pure where possible)
│   ├── data/            # Territory graph & SVG paths
│   └── types/           # Wire protocol (client ↔ server)
├── party/               # Authoritative PartyKit server + engine
├── tests/               # Vitest unit tests
├── scripts/             # Playwright UI smoke / black-box helpers
├── docs/                # Architecture notes
├── public/              # Static assets (favicon lives under src/app)
└── partykit.json        # PartyKit entry: party/index.ts
```

## Quick start

**Requires Node.js 20+.**

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

| Script | Purpose |
| --- | --- |
| `npm run dev` | Next.js + PartyKit together |
| `npm run dev:next` / `npm run dev:party` | Split terminals |
| `npm run build` && `npm start` | Production Next.js build |
| `npm test` | Vitest suite |
| `npm run lint` | ESLint |

Copy [`.env.example`](.env.example) to `.env.local` and set `NEXT_PUBLIC_PARTYKIT_HOST` (defaults to `127.0.0.1:1999` for local PartyKit).

## Engineering highlights

1. **Authoritative engine** — `party/risk-engine.ts` is a pure state machine; PartyKit only handles sockets, seating, and broadcasts.
2. **Deterministic play** — Mulberry32 RNG powers dice, decks, missions, and bots so seeded matches and regression tests are repeatable.
3. **Resume tokens** — disconnect grace lets a player reclaim their seat without breaking the room for everyone else.
4. **Shared wire types** — `src/types/game-room.ts` is imported by both the client and PartyKit so the protocol stays in one place.
5. **Bot policy as pure functions** — difficulties return a single next action per tick, making AI testable without spinning up a room.

## License & disclaimer

MIT — see [LICENSE](LICENSE).

Conqr is an independent fan project inspired by classic world-conquest board games. It is not affiliated with, endorsed by, or associated with Hasbro, Winning Moves, or the Risk® trademark.

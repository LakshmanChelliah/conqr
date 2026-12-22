# Conqr

**Conqr** is a real-time, browser-based world-conquest strategy game for friends and groups. Share one room link, claim territories on an SVG map, and fight for the board with authoritative multiplayer sync — no installs, no accounts required to play.

**Live demo:** [https://conqr.net](https://conqr.net)

## Features

- Shareable rooms — copy the URL and everyone lands in the same lobby
- Classic 42-territory board with continent bonuses, cards, and optional secret missions
- Authoritative game server for turns, dice, and troop counts (cheat-resistant)
- AI opponents (Recruit / Veteran / General) plus quickmatch vs bots
- Works by thumb or mouse: pinch-zoom map, one action card, capture odds on every target
- Tabletop look with rolling dice, moving armies, and light/dark mode, emotes, reconnect grace, rematch

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | Next.js App Router, React 19, Tailwind CSS 4, Framer Motion |
| Map | Hand-built SVG tiles |
| Realtime | PartyServer on Cloudflare Workers + `partysocket` |
| Local UI state | Zustand (ephemeral only) |
| Tests | Vitest (engine / bots / cards / missions) |

## Architecture

```mermaid
flowchart LR
  UI["Next.js client<br/>src/"]
  PK["Game room<br/>party/index.ts"]
  RE["Risk engine<br/>party/risk-engine.ts"]
  UI -->|"intents"| PK
  PK --> RE
  RE -->|"session"| PK
  PK -->|"snapshots"| UI
```

Clients send actions; the game room validates them, runs the pure risk engine, and broadcasts `RoomSnapshot`s. Dice and other randomness run only on the server. Deeper notes: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Project structure

```
conqr/
├── src/                 # Next.js app, UI, shared types & board data
│   ├── app/             # Routes (home, /game/[roomId])
│   ├── components/      # Lobby, board, dice, action card
│   ├── hooks/           # PartySocket, feel prefs, emote feed
│   ├── lib/             # Client helpers (pure where possible)
│   ├── data/            # Territory graph & SVG paths
│   └── types/           # Wire protocol (client ↔ server)
├── party/               # Authoritative game server + engine
├── tests/               # Vitest unit tests
├── scripts/             # Playwright UI smoke / black-box helpers
├── docs/                # Architecture notes
├── public/              # Static assets (favicon lives under src/app)
└── wrangler.jsonc       # Cloudflare Worker config: party/index.ts
```

## Quick start

**Requires Node.js 22.19+.**

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

| Script | Purpose |
| --- | --- |
| `npm run dev` | Next.js + game server together |
| `npm run dev:next` / `npm run dev:party` | Split terminals |
| `npm run build` && `npm start` | Production Next.js build |
| `npm test` | Vitest suite |
| `npm run lint` | ESLint |
| `npm run typecheck:party` | Type-check the game server |
| `npm run deploy:party` | Deploy the game server to Cloudflare |

Copy [`.env.example`](.env.example) to `.env.local` and set `NEXT_PUBLIC_PARTYKIT_HOST` (defaults to `127.0.0.1:1999` for the local game server).

## Deploy

The frontend deploys to Vercel. The game server deploys separately to Cloudflare Workers:

1. `npx wrangler login`, then `npm run deploy:party`.
2. Set `NEXT_PUBLIC_PARTYKIT_HOST` in Vercel to the Worker host it prints (no `https://`), and redeploy the frontend.

Rooms live in memory, so deploying the game server ends matches in progress.

## Engineering highlights

1. **Authoritative engine** — `party/risk-engine.ts` is a pure state machine; the room only handles sockets, seating, and broadcasts.
2. **Deterministic play** — Mulberry32 RNG powers dice, decks, missions, and bots so seeded matches and regression tests are repeatable.
3. **Resume tokens** — disconnect grace lets a player reclaim their seat without breaking the room for everyone else.
4. **Shared wire types** — `src/types/game-room.ts` is imported by both the client and the server so the protocol stays in one place.
5. **Bot policy as pure functions** — difficulties return a single next action per tick, making AI testable without spinning up a room.

## License & disclaimer

MIT — see [LICENSE](LICENSE).

Conqr is an independent fan project inspired by classic world-conquest board games. It is not affiliated with, endorsed by, or associated with Hasbro, Winning Moves, or the Risk® trademark.

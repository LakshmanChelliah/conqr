# Architecture

Conqr splits **presentation** (Next.js) from **authoritative multiplayer state** (PartyServer on Cloudflare Workers, one Durable Object per room). Clients never roll dice or mutate troop counts locally; they send intents and render snapshots.

```mermaid
flowchart LR
  Browser["Browser / Next.js UI"]
  Party["Game room<br/>party/index.ts"]
  Engine["Risk engine<br/>party/risk-engine.ts"]
  Browser -->|"ClientToServerMessage"| Party
  Party -->|"validate + apply"| Engine
  Engine -->|"GameSession"| Party
  Party -->|"RoomSnapshot broadcast"| Browser
```

## Components

| Layer | Role |
| --- | --- |
| `src/app` | App Router pages, metadata, global Field Ops theme |
| `src/components` | Lobby, battle map, HUD, mobile docks |
| `src/hooks/use-game-socket.ts` | PartySocket lifecycle, resume tokens, outbound actions |
| `src/types/game-room.ts` | Shared wire types (client ↔ server) |
| `party/index.ts` | Room I/O, seats, bots, reconnect grace, broadcasts |
| `party/risk-engine.ts` | Pure rules: setup, combat, cards, missions, win checks |
| `party/bot-policy.ts` | Deterministic bot decisions (seeded RNG) |

## Invariants

1. **Turn protection** — only the active seat’s connection may draft, attack, fortify, or trade (enforced in the engine; UI mirrors for UX).
2. **Server-side randomness** — dice, deck shuffle, missions, and bot choices use `party/rng.ts` on the server.
3. **Shareable rooms** — room id lives in the URL (`/game/[roomId]`); friends join the same game room.
4. **Snapshots are public; dossiers are private** — hand/mission go only to the owning seat.

See the root [README](../README.md) for quick start and engineering highlights.

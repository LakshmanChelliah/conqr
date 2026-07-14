/**
 * Lobby-row → public seat DTO for RoomSnapshot broadcasts.
 *
 * Keeps `isBot` / `botDifficulty` on the wire so clients can badge bots,
 * filter quickmatch humans, and offer remove-bot without peeking at private
 * lobby state.
 */
import type { LobbyRow } from "./risk-engine";
import type { PlayerPublic } from "../src/types/game-room";

/**
 * Maps a lobby row to the public seat shape broadcast in lobby snapshots.
 * Must include `isBot` / `botDifficulty` so clients can tell bots from humans
 * (quickmatch human filter, roster Bot badge, remove-bot).
 */
export function lobbyRowToPlayerPublic(r: LobbyRow, i: number): PlayerPublic {
  return {
    connectionId: r.connectionId,
    playerIndex: i,
    colorIndex: r.profileApplied ? r.colorIndex : i % 6,
    displayName: r.displayName.length > 0 ? r.displayName : "Recruit",
    connectedAt: r.connectedAt,
    status: "active",
    profileApplied: r.profileApplied,
    ...(r.isBot
      ? { isBot: true as const, botDifficulty: r.botDifficulty ?? ("recruit" as const) }
      : {}),
  };
}

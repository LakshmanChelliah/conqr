import type { GamePhase, PlayerPublic } from "@/types/game-room";

/**
 * Resolve the local player's seat from a snapshot.
 *
 * - In `lobby` the seat is only matched by connection id (resume tokens are not
 *   issued until a match begins).
 * - In every other phase we first try the connection id; if the seat row is
 *   currently disconnected its `connectionId` is empty, so we fall back to the
 *   stored resume `playerIndex` until the server accepts the resume.
 */
export function resolveMySeat(
  players: PlayerPublic[],
  phase: GamePhase,
  myConnectionId: string | null,
  resumePlayerIndex: number | null
): PlayerPublic | undefined {
  if (phase === "lobby") {
    return myConnectionId ? players.find((p) => p.connectionId === myConnectionId) : undefined;
  }
  if (myConnectionId) {
    const byConn = players.find((p) => p.connectionId === myConnectionId);
    if (byConn) return byConn;
  }
  if (resumePlayerIndex !== null) {
    return players.find((p) => p.playerIndex === resumePlayerIndex);
  }
  return undefined;
}

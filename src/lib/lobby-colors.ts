import type { RoomSnapshot } from "@/types/game-room";

/** Color indices 0–5 already committed by other players who finished lobby setup. */
export function lobbyTakenColorIndices(
  snapshot: RoomSnapshot | null,
  selfConnectionId: string | null
): Set<number> {
  const taken = new Set<number>();
  if (!snapshot || snapshot.phase !== "lobby" || !selfConnectionId) return taken;
  for (const p of snapshot.players) {
    if (p.connectionId === selfConnectionId) continue;
    if (!p.profileApplied) continue;
    taken.add(((p.colorIndex % 6) + 6) % 6);
  }
  return taken;
}

export function firstFreeLobbyColor(taken: ReadonlySet<number>): number {
  for (let i = 0; i < 6; i++) {
    if (!taken.has(i)) return i;
  }
  return 0;
}

export function normalizeColorIndex(index: number): number {
  return ((Math.floor(index) % 6) + 6) % 6;
}

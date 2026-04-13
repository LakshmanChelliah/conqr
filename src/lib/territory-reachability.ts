import { TERRITORY_BY_ID } from "@/data/risk-board";
import type { TerritoryPublicState } from "@/types/game-room";

/**
 * Whether `to` is reachable from `from` by moving only through territories owned by `playerIndex`.
 * Must stay aligned with `canReach` in `party/risk-engine.ts`.
 */
export function canReachOwnTerritory(
  ts: TerritoryPublicState,
  playerIndex: number,
  from: string,
  to: string
): boolean {
  if (from === to) return true;
  if (!TERRITORY_BY_ID[from] || !TERRITORY_BY_ID[to]) return false;
  const visited = new Set<string>([from]);
  const q = [from];
  while (q.length) {
    const cur = q.pop()!;
    if (cur === to) return true;
    for (const nb of TERRITORY_BY_ID[cur]?.adjacency ?? []) {
      if (visited.has(nb)) continue;
      if ((ts[nb]?.ownerIndex ?? -1) !== playerIndex) continue;
      visited.add(nb);
      q.push(nb);
    }
  }
  return false;
}

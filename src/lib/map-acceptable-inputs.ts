import { TERRITORIES, TERRITORY_BY_ID } from "@/data/risk-board";
import { canReachOwnTerritory } from "@/lib/territory-reachability";
import type { RoomSnapshot } from "@/types/game-room";

/** Territories the local player may productively click, matching `onTerritoryClick` in `game-battle-view`. */
export function computeAcceptableTerritoryIds(args: {
  snapshot: RoomSnapshot;
  myPlayerIndex: number;
  isMyTurn: boolean;
  attackFromId: string | null;
  fortifyFrom: string | null;
}): Set<string> {
  const { snapshot, myPlayerIndex, isMyTurn, attackFromId, fortifyFrom } = args;
  const out = new Set<string>();
  if (!isMyTurn) return out;

  const { phase, territoryState, setup, playing } = snapshot;
  const ts = territoryState;

  if (phase === "setupClaim" && setup) {
    for (const t of TERRITORIES) {
      const o = ts[t.id]?.ownerIndex ?? -1;
      if (o < 0 || o === myPlayerIndex) out.add(t.id);
    }
    return out;
  }

  if (phase === "setupDeploy" && setup) {
    for (const t of TERRITORIES) {
      if (ts[t.id]?.ownerIndex === myPlayerIndex) out.add(t.id);
    }
    return out;
  }

  if (phase !== "playing" || !playing) return out;

  if (playing.pendingCapture) return out;

  if (playing.subPhase === "spin") return out;

  if (playing.subPhase === "reinforce" && playing.reinforcementsRemaining > 0) {
    for (const t of TERRITORIES) {
      if (ts[t.id]?.ownerIndex === myPlayerIndex) out.add(t.id);
    }
    return out;
  }

  if (playing.subPhase === "attack") {
    for (const t of TERRITORIES) {
      const owner = ts[t.id]?.ownerIndex;
      const armies = ts[t.id]?.armies ?? 0;
      if (owner !== myPlayerIndex || armies < 2) continue;
      const meta = TERRITORY_BY_ID[t.id];
      const canTarget = meta?.adjacency.some((adj) => {
        const o = ts[adj]?.ownerIndex ?? -1;
        return o === -1 || (o >= 0 && o !== myPlayerIndex);
      });
      if (canTarget) out.add(t.id);
    }
    if (attackFromId) out.add(attackFromId);
    return out;
  }

  if (playing.subPhase === "fortify") {
    if (!fortifyFrom) {
      for (const t of TERRITORIES) {
        const cell = ts[t.id];
        if (cell?.ownerIndex === myPlayerIndex && cell.armies >= 2) out.add(t.id);
      }
      return out;
    }
    for (const t of TERRITORIES) {
      if (ts[t.id]?.ownerIndex !== myPlayerIndex) continue;
      if (canReachOwnTerritory(ts, myPlayerIndex, fortifyFrom, t.id)) out.add(t.id);
    }
    return out;
  }

  return out;
}

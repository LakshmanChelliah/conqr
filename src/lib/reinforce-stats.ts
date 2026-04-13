/**
 * Reinforcement math shared with `party/risk-engine.ts` — keep in sync.
 */
import {
  CONTINENT_TERRITORY_IDS,
  getContinentBonus,
  TERRITORY_IDS,
  type ContinentId,
} from "@/data/risk-board";
import type { TerritoryPublicState } from "@/types/game-room";

export function countOwnedTerritories(ts: TerritoryPublicState, playerIndex: number): number {
  let n = 0;
  for (const id of TERRITORY_IDS) {
    if (ts[id].ownerIndex === playerIndex) n += 1;
  }
  return n;
}

export function sumArmiesForPlayer(ts: TerritoryPublicState, playerIndex: number): number {
  let s = 0;
  for (const id of TERRITORY_IDS) {
    if (ts[id].ownerIndex === playerIndex) s += ts[id].armies;
  }
  return s;
}

export function continentBonusForPlayer(ts: TerritoryPublicState, playerIndex: number): number {
  let bonus = 0;
  (Object.keys(CONTINENT_TERRITORY_IDS) as ContinentId[]).forEach((c) => {
    const ids = CONTINENT_TERRITORY_IDS[c];
    if (ids.every((tid) => ts[tid].ownerIndex === playerIndex)) {
      bonus += getContinentBonus(c);
    }
  });
  return bonus;
}

export function reinforceTerritoryComponent(ts: TerritoryPublicState, playerIndex: number): number {
  const owned = countOwnedTerritories(ts, playerIndex);
  return Math.max(2, Math.floor(owned / 3));
}

export function reinforceGrant(ts: TerritoryPublicState, playerIndex: number): number {
  return reinforceTerritoryComponent(ts, playerIndex) + continentBonusForPlayer(ts, playerIndex);
}

export function ownedContinentBonuses(
  ts: TerritoryPublicState,
  playerIndex: number
): { continentId: ContinentId; bonus: number }[] {
  const out: { continentId: ContinentId; bonus: number }[] = [];
  (Object.keys(CONTINENT_TERRITORY_IDS) as ContinentId[]).forEach((c) => {
    const ids = CONTINENT_TERRITORY_IDS[c];
    if (ids.every((tid) => ts[tid].ownerIndex === playerIndex)) {
      out.push({ continentId: c, bonus: getContinentBonus(c) });
    }
  });
  return out;
}

/** Snapshot-only breakdown for HUD (must match reinforceGrant). */
export function reinforceSnapshotDetail(ts: TerritoryPublicState, playerIndex: number) {
  const fromTerritories = reinforceTerritoryComponent(ts, playerIndex);
  const list = ownedContinentBonuses(ts, playerIndex);
  const fromContinents = list.reduce((s, x) => s + x.bonus, 0);
  return {
    fromTerritories,
    fromContinents,
    continents: list.map((x) => ({ id: x.continentId, bonus: x.bonus })),
  };
}

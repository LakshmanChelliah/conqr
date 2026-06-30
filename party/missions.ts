/**
 * Mission win-condition definitions, dealing, and predicate checks. Pure
 * functions — the authoritative mission list lives on the `GameSession`.
 *
 * Six mission archetypes (from the plan):
 *   1. Hold any 2 specific continents.
 *   2. Hold 2 specific continents + any 1 more continent.
 *   3. Hold 24 territories (any).
 *   4. Hold 18 territories, each garrisoned with ≥2 armies.
 *   5. Eliminate a specific seat color (substitute "hold 24" if the target is
 *      self or already out at deal time).
 *   6. Hold any 3 continents.
 *
 * Dealing constraints:
 *   - With ≥3 players, no two eliminate-seat missions ever target the same
 *     seat (otherwise simultaneous wins are weird). For 2 players, the
 *     eliminate-seat variant is omitted to avoid trivial first-strike wins.
 *   - Every player gets exactly one mission. The list of available continent
 *     pairings is fixed and known to all players (without their specifics).
 */
import { CONTINENT_ID_ORDER, type ContinentId } from "../src/data/risk-board";
import type { Mission, TerritoryPublicState } from "../src/types/game-room";
import { TERRITORY_BY_ID, TERRITORY_IDS } from "../src/data/risk-board";

/** All ordered pairs (a, b) with a < b across the 6 continents. */
const CONTINENT_PAIRS: ReadonlyArray<[ContinentId, ContinentId]> = (() => {
  const pairs: [ContinentId, ContinentId][] = [];
  for (let i = 0; i < CONTINENT_ID_ORDER.length; i++) {
    for (let j = i + 1; j < CONTINENT_ID_ORDER.length; j++) {
      pairs.push([CONTINENT_ID_ORDER[i]!, CONTINENT_ID_ORDER[j]!]);
    }
  }
  return pairs;
})();

/** Total territories per continent, used by the "hold continent" checks. */
const CONTINENT_SIZE: Record<ContinentId, number> = (() => {
  const counts: Record<ContinentId, number> = {
    north_america: 0,
    south_america: 0,
    europe: 0,
    africa: 0,
    asia: 0,
    australia: 0,
  };
  for (const id of TERRITORY_IDS) {
    counts[TERRITORY_BY_ID[id]!.continentId] += 1;
  }
  return counts;
})();

/** True when `playerIndex` controls every territory in `continent`. */
function holdsContinent(
  ts: TerritoryPublicState,
  playerIndex: number,
  continent: ContinentId
): boolean {
  let owned = 0;
  for (const id of TERRITORY_IDS) {
    const meta = TERRITORY_BY_ID[id]!;
    if (meta.continentId !== continent) continue;
    if (ts[id]?.ownerIndex !== playerIndex) return false;
    owned += 1;
  }
  return owned === CONTINENT_SIZE[continent];
}

function countContinentsHeld(ts: TerritoryPublicState, playerIndex: number): number {
  let n = 0;
  for (const c of CONTINENT_ID_ORDER) {
    if (holdsContinent(ts, playerIndex, c)) n += 1;
  }
  return n;
}

function countOwnedTerritories(ts: TerritoryPublicState, playerIndex: number): number {
  let n = 0;
  for (const id of TERRITORY_IDS) {
    if (ts[id]?.ownerIndex === playerIndex) n += 1;
  }
  return n;
}

function countOwnedTerritoriesAtLeastArmies(
  ts: TerritoryPublicState,
  playerIndex: number,
  minArmies: number
): number {
  let n = 0;
  for (const id of TERRITORY_IDS) {
    const cell = ts[id];
    if (cell?.ownerIndex === playerIndex && cell.armies >= minArmies) n += 1;
  }
  return n;
}

/**
 * Has `playerIndex` fulfilled their mission? Caller is responsible for
 * suppressing eliminate-seat wins when the target is still alive — `isSeatOut`
 * is consulted only when the mission kind requires it.
 */
export function missionAchieved(
  mission: Mission,
  playerIndex: number,
  ts: TerritoryPublicState,
  isSeatOut: (idx: number) => boolean
): boolean {
  switch (mission.kind) {
    case "hold_two_continents":
      return (
        holdsContinent(ts, playerIndex, mission.continents[0] as ContinentId) &&
        holdsContinent(ts, playerIndex, mission.continents[1] as ContinentId)
      );
    case "hold_two_continents_plus_one": {
      const [a, b] = mission.continents;
      if (!holdsContinent(ts, playerIndex, a as ContinentId)) return false;
      if (!holdsContinent(ts, playerIndex, b as ContinentId)) return false;
      for (const c of CONTINENT_ID_ORDER) {
        if (c === a || c === b) continue;
        if (holdsContinent(ts, playerIndex, c)) return true;
      }
      return false;
    }
    case "hold_24_territories":
      return countOwnedTerritories(ts, playerIndex) >= 24;
    case "hold_18_territories_two_armies":
      return countOwnedTerritoriesAtLeastArmies(ts, playerIndex, 2) >= 18;
    case "eliminate_seat":
      return isSeatOut(mission.targetPlayerIndex);
    case "hold_three_continents":
      return countContinentsHeld(ts, playerIndex) >= 3;
  }
}

/**
 * Available mission archetypes the dealer pulls from. For
 * `eliminate_seat` the dealer fills `targetPlayerIndex` per recipient and
 * substitutes a fallback mission when needed (target is self / already out).
 */
type ArchetypeKind = Mission["kind"];

const NON_TARGETED_ARCHETYPES: ArchetypeKind[] = [
  "hold_two_continents",
  "hold_two_continents_plus_one",
  "hold_24_territories",
  "hold_18_territories_two_armies",
  "hold_three_continents",
];

/**
 * Deal one mission per player using `rng()` for choices. Eliminate-seat
 * targeting is unique per match (no two players asked to take down the same
 * seat) when there are ≥3 players; with exactly 2 players the eliminate
 * archetype is replaced by "hold 24 territories" to avoid forced races.
 */
export function dealMissions(
  playerCount: number,
  rng: () => number,
  isSeatAlive: (idx: number) => boolean = () => true
): Mission[] {
  if (playerCount < 2) return [];
  const usedEliminationTargets = new Set<number>();
  const out: Mission[] = [];

  for (let i = 0; i < playerCount; i++) {
    const includeEliminate = playerCount >= 3;
    const pool: ArchetypeKind[] = includeEliminate
      ? [...NON_TARGETED_ARCHETYPES, "eliminate_seat"]
      : NON_TARGETED_ARCHETYPES;
    const kind = pool[Math.floor(rng() * pool.length)]!;

    if (kind === "eliminate_seat") {
      const eligible: number[] = [];
      for (let t = 0; t < playerCount; t++) {
        if (t === i) continue;
        if (usedEliminationTargets.has(t)) continue;
        if (!isSeatAlive(t)) continue;
        eligible.push(t);
      }
      if (eligible.length === 0) {
        out.push({ id: `m:${i}`, kind: "hold_24_territories" });
        continue;
      }
      const target = eligible[Math.floor(rng() * eligible.length)]!;
      usedEliminationTargets.add(target);
      out.push({ id: `m:${i}`, kind: "eliminate_seat", targetPlayerIndex: target });
    } else if (kind === "hold_two_continents") {
      const [a, b] = CONTINENT_PAIRS[Math.floor(rng() * CONTINENT_PAIRS.length)]!;
      out.push({ id: `m:${i}`, kind, continents: [a, b] });
    } else if (kind === "hold_two_continents_plus_one") {
      const [a, b] = CONTINENT_PAIRS[Math.floor(rng() * CONTINENT_PAIRS.length)]!;
      out.push({ id: `m:${i}`, kind, continents: [a, b] });
    } else {
      out.push({ id: `m:${i}`, kind } as Mission);
    }
  }
  return out;
}

/** UI helper: short human description of a mission, no mission id leakage. */
export function describeMission(mission: Mission, playerLabel: (idx: number) => string): string {
  switch (mission.kind) {
    case "hold_two_continents":
      return `Hold ${prettyContinent(mission.continents[0] as ContinentId)} and ${prettyContinent(mission.continents[1] as ContinentId)}.`;
    case "hold_two_continents_plus_one":
      return `Hold ${prettyContinent(mission.continents[0] as ContinentId)}, ${prettyContinent(mission.continents[1] as ContinentId)}, and any other continent.`;
    case "hold_24_territories":
      return "Hold 24 territories — any 24.";
    case "hold_18_territories_two_armies":
      return "Hold 18 territories, each with at least 2 armies.";
    case "eliminate_seat":
      return `Eliminate ${playerLabel(mission.targetPlayerIndex)}.`;
    case "hold_three_continents":
      return "Hold any 3 continents.";
  }
}

function prettyContinent(id: ContinentId): string {
  switch (id) {
    case "north_america":
      return "North America";
    case "south_america":
      return "South America";
    case "europe":
      return "Europe";
    case "africa":
      return "Africa";
    case "asia":
      return "Asia";
    case "australia":
      return "Australia";
  }
}

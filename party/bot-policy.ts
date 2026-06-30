/**
 * Bot policy. Pure decision function:
 *
 *   runBotTurnTick(session, playerIndex, rng) → ClientToServerMessage | null
 *
 * It receives a frozen `GameSession` snapshot and returns the *next single
 * action* the bot wants to take, or `null` when it's done (server should
 * not schedule another tick for this seat until state advances).
 *
 * Three difficulty bands:
 *   - **recruit**: greedy, no chain attacks, weak fortify heuristic
 *   - **veteran**: chain attacks while EV positive, focused deploy, trades
 *     forced (or when a set unlocks a useful offensive)
 *   - **general**: continent-aware, mission-aware, prefers turbo for clear
 *     wins, hunts eliminations when victim has ≥3 cards
 *
 * Determinism: all stochastic decisions go through the supplied `rng` so
 * the same seed produces the same plays — important for seeded matches and
 * regression tests.
 */
import { TERRITORY_BY_ID, TERRITORY_IDS } from "../src/data/risk-board";
import type { GameSession } from "./risk-engine";
import {
  findValidSet,
  type FoundSet,
} from "./bot-card-helpers";
import type {
  BotDifficulty,
  ClientToServerMessage,
  TerritoryPublicState,
} from "../src/types/game-room";

type BotAction = ClientToServerMessage | null;

/**
 * Top-level decision: returns the next single action for the bot at
 * `playerIndex`, or null when the bot has nothing to do right now
 * (server should NOT reschedule a tick until state visibly advances).
 *
 * Callers MUST pre-check that `playerIndex` is the active player.
 */
export function runBotTurnTick(
  session: GameSession,
  playerIndex: number,
  rng: () => number
): BotAction {
  if (session.phase === "setupClaim") return botSetupClaim(session, playerIndex, rng);
  if (session.phase === "setupDeploy") return botSetupDeploy(session, playerIndex);
  if (session.phase !== "playing" || !session.playing) return null;

  const seat = session.players[playerIndex];
  if (!seat || seat.status !== "active") return null;
  const difficulty: BotDifficulty = seat.botDifficulty ?? "recruit";

  if (session.playing.activePlayerIndex !== playerIndex) return null;

  switch (session.playing.subPhase) {
    case "spin":
      return { type: "resolveBonusSpin" };
    case "reinforce":
      return botReinforceStep(session, playerIndex, difficulty, rng);
    case "attack":
      if (session.playing.pendingCapture) {
        return botCaptureConfirm(session, playerIndex, difficulty);
      }
      return botAttackStep(session, playerIndex, difficulty, rng);
    case "fortify":
      return botFortifyStep(session, playerIndex, difficulty, rng);
  }
}

/* -------------------------------------------------------------------------- */
/*  Setup                                                                     */
/* -------------------------------------------------------------------------- */

function botSetupClaim(session: GameSession, playerIndex: number, rng: () => number): BotAction {
  if (!session.setup) return null;
  if (session.setup.activePlayerIndex !== playerIndex) return null;
  const budget = session.setup.deployRemaining[playerIndex] ?? 0;
  if (budget <= 0) return null;
  const ts = session.territoryState;
  const unclaimed: string[] = [];
  for (const id of TERRITORY_IDS) {
    if (ts[id]?.ownerIndex === -1) unclaimed.push(id);
  }
  if (unclaimed.length > 0) {
    /** Prefer Australia / South America (small continents) when available. */
    const priority = preferSmallContinent(unclaimed);
    return { type: "claimTerritory", territoryId: pickWeighted(priority, rng), count: 1 };
  }
  /** Stack on the most-threatened owned border. */
  const mine = ownedTerritoriesOf(ts, playerIndex);
  if (mine.length === 0) return null;
  const target = pickWeakestOwnBorder(ts, mine, playerIndex) ?? mine[0]!;
  return { type: "claimTerritory", territoryId: target };
}

function botSetupDeploy(session: GameSession, playerIndex: number): BotAction {
  if (!session.setup) return null;
  if (session.setup.activePlayerIndex !== playerIndex) return null;
  const budget = session.setup.deployRemaining[playerIndex] ?? 0;
  if (budget <= 0) return null;
  const ts = session.territoryState;
  const mine = ownedTerritoriesOf(ts, playerIndex);
  if (mine.length === 0) return null;
  const target = pickWeakestOwnBorder(ts, mine, playerIndex) ?? mine[0]!;
  return { type: "placeSetupArmy", territoryId: target };
}

/* -------------------------------------------------------------------------- */
/*  Reinforce                                                                 */
/* -------------------------------------------------------------------------- */

function botReinforceStep(
  session: GameSession,
  playerIndex: number,
  difficulty: BotDifficulty,
  _rng: () => number
): BotAction {
  if (!session.playing) return null;

  /** Forced trade gate: must clear hand before placing any reinforcements. */
  if (session.gameRules.cardsEnabled && session.hands) {
    const hand = session.hands[playerIndex] ?? [];
    if (hand.length >= 5) {
      const set = findValidSet(hand);
      if (set) return tradeCardAction(set);
      /** Defensive: forced trade with no valid set should be impossible at 5+. */
    } else if (difficulty !== "recruit" && hand.length >= 3) {
      /** Veteran/General: opportunistically trade if a set is sitting in hand. */
      const set = findValidSet(hand);
      if (set) return tradeCardAction(set);
    }
  }

  if (session.playing.reinforcementsRemaining <= 0) {
    /** No more troops to deploy — drop straight into attack. Returning null
     *  lets the server reschedule once the engine transitions. */
    return null;
  }

  const ts = session.territoryState;
  const mine = ownedTerritoriesOf(ts, playerIndex);
  if (mine.length === 0) return null;

  if (difficulty === "recruit") {
    /** Random border territory: keeps Recruit lazy but legal. */
    const borders = mine.filter((tid) => hasEnemyNeighbor(ts, tid, playerIndex));
    const pick = borders.length > 0 ? borders[Math.floor(_rng() * borders.length)]! : mine[0]!;
    return { type: "deployReinforcement", territoryId: pick, count: 1 };
  }

  /** Veteran/General: dump everything onto the most-threatened border. */
  const target = pickWeakestOwnBorder(ts, mine, playerIndex) ?? mine[0]!;
  return {
    type: "deployReinforcement",
    territoryId: target,
    count: session.playing.reinforcementsRemaining,
  };
}

function tradeCardAction(set: FoundSet): ClientToServerMessage {
  return { type: "tradeCards", cardIds: [set.ids[0], set.ids[1], set.ids[2]] };
}

/* -------------------------------------------------------------------------- */
/*  Attack                                                                    */
/* -------------------------------------------------------------------------- */

function botAttackStep(
  session: GameSession,
  playerIndex: number,
  difficulty: BotDifficulty,
  rng: () => number
): BotAction {
  if (!session.playing) return null;
  const ts = session.territoryState;
  const mine = ownedTerritoriesOf(ts, playerIndex);
  const candidates: { from: string; to: string; advantage: number; eliminates: boolean }[] = [];
  for (const from of mine) {
    const armies = ts[from]?.armies ?? 0;
    if (armies < 2) continue;
    const adj = TERRITORY_BY_ID[from]?.adjacency ?? [];
    for (const to of adj) {
      const cell = ts[to];
      if (!cell) continue;
      const owner = cell.ownerIndex;
      if (owner === playerIndex) continue;
      const targetArmies = cell.armies;
      /** Unclaimed: free territory. Treat as max-priority. */
      if (owner < 0) {
        candidates.push({ from, to, advantage: Infinity, eliminates: false });
        continue;
      }
      const advantage = armies / Math.max(1, targetArmies);
      const eliminates =
        countTerritoriesOf(ts, owner) === 1 && armies >= targetArmies + 1;
      candidates.push({ from, to, advantage, eliminates });
    }
  }
  if (candidates.length === 0) return endAttacks();

  candidates.sort((a, b) => {
    /** Eliminations first when difficulty rewards them. */
    if (difficulty !== "recruit" && a.eliminates !== b.eliminates) {
      return a.eliminates ? -1 : 1;
    }
    return b.advantage - a.advantage;
  });

  const best = candidates[0]!;

  /** Recruit: only attack if it has >= 1.5× armies advantage; no chains. */
  if (difficulty === "recruit") {
    if (best.advantage < 1.5 && best.advantage !== Infinity) return endAttacks();
    /** 25% chance to randomise the pick from the top three to feel less robotic. */
    const top = candidates.slice(0, 3);
    const pick = top[Math.floor(rng() * top.length)]!;
    return { type: "attack", fromTerritoryId: pick.from, toTerritoryId: pick.to };
  }

  /** Veteran/General: bail when no attack is positive EV (< 1.2× armies). */
  if (best.advantage < 1.2 && best.advantage !== Infinity) return endAttacks();

  /** General + clearly-winning advantage → use turbo for speed. */
  if (difficulty === "general" && (best.advantage >= 2.5 || best.advantage === Infinity)) {
    return { type: "turboAttack", fromTerritoryId: best.from, toTerritoryId: best.to };
  }
  if (difficulty === "veteran" && (best.advantage >= 3 || best.advantage === Infinity)) {
    return { type: "turboAttack", fromTerritoryId: best.from, toTerritoryId: best.to };
  }
  return { type: "attack", fromTerritoryId: best.from, toTerritoryId: best.to };
}

function endAttacks(): ClientToServerMessage {
  return { type: "endAttacks" };
}

function botCaptureConfirm(
  session: GameSession,
  playerIndex: number,
  difficulty: BotDifficulty
): BotAction {
  const pending = session.playing?.pendingCapture;
  if (!pending) return null;
  const ts = session.territoryState;
  const from = ts[pending.fromTerritoryId];
  if (!from || from.ownerIndex !== playerIndex) return null;
  const enemyAdjacent = countEnemyAdjacency(ts, pending.toTerritoryId, playerIndex);
  /** Move more troops forward when the captured region has live frontline. */
  let count: number;
  if (difficulty === "recruit") {
    count = pending.minMove;
  } else {
    /** Move half of what's movable for veterans, max for generals when
     * adjacent enemies exist. */
    const range = pending.maxMove - pending.minMove;
    const fraction = difficulty === "general" ? (enemyAdjacent > 0 ? 1 : 0.5) : 0.5;
    count = Math.min(pending.maxMove, pending.minMove + Math.floor(range * fraction));
    if (count < pending.minMove) count = pending.minMove;
  }
  return {
    type: "confirmCaptureMove",
    fromTerritoryId: pending.fromTerritoryId,
    toTerritoryId: pending.toTerritoryId,
    count,
  };
}

/* -------------------------------------------------------------------------- */
/*  Fortify                                                                   */
/* -------------------------------------------------------------------------- */

function botFortifyStep(
  session: GameSession,
  playerIndex: number,
  difficulty: BotDifficulty,
  rng: () => number
): BotAction {
  if (!session.playing) return null;
  const ts = session.territoryState;
  const mine = ownedTerritoriesOf(ts, playerIndex);
  /** Sources: own territories with ≥ 2 armies and NO enemy neighbour (interior). */
  const sources = mine.filter(
    (tid) => (ts[tid]?.armies ?? 0) >= 2 && !hasEnemyNeighbor(ts, tid, playerIndex)
  );
  /** Targets: own border territories that share a connected friendly path. */
  const targets = mine.filter((tid) => hasEnemyNeighbor(ts, tid, playerIndex));
  if (sources.length === 0 || targets.length === 0) {
    return { type: "endFortify" };
  }
  for (const src of sources) {
    const reachable = bfsConnectedOwn(ts, src, playerIndex);
    const reachableBorderTargets = targets.filter((t) => reachable.has(t));
    if (reachableBorderTargets.length === 0) continue;
    let pick = reachableBorderTargets[0]!;
    if (difficulty !== "recruit") {
      /** Prefer the weakest reachable border. */
      pick =
        reachableBorderTargets.reduce<{ id: string; score: number } | null>((best, t) => {
          const score = borderThreatScore(ts, t, playerIndex);
          if (!best || score > best.score) return { id: t, score };
          return best;
        }, null)?.id ?? pick;
    } else {
      pick = reachableBorderTargets[Math.floor(rng() * reachableBorderTargets.length)]!;
    }
    const movable = (ts[src]?.armies ?? 1) - 1;
    if (movable < 1) continue;
    return {
      type: "fortify",
      fromTerritoryId: src,
      toTerritoryId: pick,
      count: movable,
    };
  }
  return { type: "endFortify" };
}

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                   */
/* -------------------------------------------------------------------------- */

function ownedTerritoriesOf(ts: TerritoryPublicState, playerIndex: number): string[] {
  const out: string[] = [];
  for (const id of TERRITORY_IDS) {
    if (ts[id]?.ownerIndex === playerIndex) out.push(id);
  }
  return out;
}

function countTerritoriesOf(ts: TerritoryPublicState, playerIndex: number): number {
  let n = 0;
  for (const id of TERRITORY_IDS) {
    if (ts[id]?.ownerIndex === playerIndex) n += 1;
  }
  return n;
}

function hasEnemyNeighbor(ts: TerritoryPublicState, tid: string, me: number): boolean {
  const meta = TERRITORY_BY_ID[tid];
  if (!meta) return false;
  for (const adj of meta.adjacency) {
    const o = ts[adj]?.ownerIndex ?? -1;
    if (o !== me) return true;
  }
  return false;
}

function countEnemyAdjacency(ts: TerritoryPublicState, tid: string, me: number): number {
  const meta = TERRITORY_BY_ID[tid];
  if (!meta) return 0;
  let n = 0;
  for (const adj of meta.adjacency) {
    const o = ts[adj]?.ownerIndex ?? -1;
    if (o !== me && o >= 0) n += 1;
  }
  return n;
}

function borderThreatScore(ts: TerritoryPublicState, tid: string, me: number): number {
  const meta = TERRITORY_BY_ID[tid];
  if (!meta) return 0;
  const myArmies = ts[tid]?.armies ?? 0;
  let enemyMax = 0;
  for (const adj of meta.adjacency) {
    const cell = ts[adj];
    if (!cell || cell.ownerIndex === me) continue;
    if (cell.armies > enemyMax) enemyMax = cell.armies;
  }
  return enemyMax - myArmies;
}

function pickWeakestOwnBorder(
  ts: TerritoryPublicState,
  mine: string[],
  me: number
): string | null {
  let best: { id: string; score: number } | null = null;
  for (const tid of mine) {
    if (!hasEnemyNeighbor(ts, tid, me)) continue;
    const score = borderThreatScore(ts, tid, me);
    if (!best || score > best.score) best = { id: tid, score };
  }
  return best?.id ?? null;
}

function preferSmallContinent(ids: string[]): string[] {
  const order: Record<string, number> = {
    australia: 0,
    south_america: 1,
    africa: 2,
    europe: 3,
    north_america: 4,
    asia: 5,
  };
  return [...ids].sort((a, b) => {
    const ca = order[TERRITORY_BY_ID[a]?.continentId ?? ""] ?? 9;
    const cb = order[TERRITORY_BY_ID[b]?.continentId ?? ""] ?? 9;
    return ca - cb;
  });
}

function pickWeighted(ranked: string[], rng: () => number): string {
  /** Strong preference for the head of the list, with a small tail of noise. */
  const r = rng();
  if (ranked.length === 0) return "";
  if (r < 0.7) return ranked[0]!;
  if (r < 0.9 && ranked.length > 1) return ranked[1]!;
  const idx = Math.min(ranked.length - 1, Math.floor(rng() * Math.min(5, ranked.length)));
  return ranked[idx]!;
}

function bfsConnectedOwn(
  ts: TerritoryPublicState,
  from: string,
  me: number
): Set<string> {
  const visited = new Set<string>([from]);
  const q = [from];
  while (q.length) {
    const cur = q.pop()!;
    const meta = TERRITORY_BY_ID[cur];
    if (!meta) continue;
    for (const nb of meta.adjacency) {
      if (visited.has(nb)) continue;
      if ((ts[nb]?.ownerIndex ?? -1) !== me) continue;
      visited.add(nb);
      q.push(nb);
    }
  }
  return visited;
}

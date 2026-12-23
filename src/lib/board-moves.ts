/**
 * Works out what just happened on the board by comparing two server snapshots,
 * so the client can animate every move (its own, a friend's, or a bot's) the
 * same way without extra network messages.
 */
import { CONTINENT_ID_ORDER, CONTINENT_TERRITORY_IDS, TERRITORY_BY_ID, TERRITORY_IDS, type ContinentId } from "@/data/risk-board";
import type { RoomSnapshot, TerritoryPublicState } from "@/types/game-room";

export type BoardMove =
  /** Armies dropped onto a region from the box. */
  | { kind: "place"; at: string; count: number; owner: number }
  /** A bare region gets its first owner. */
  | { kind: "claim"; at: string; owner: number }
  | {
      kind: "battle";
      from: string;
      to: string;
      attacker: number;
      defender: number;
      attackerLoss: number;
      defenderLoss: number;
      captured: boolean;
    }
  /** Armies slide over land: fortify, or the follow-up after a capture. */
  | { kind: "march"; path: string[]; count: number; owner: number }
  /** Armies left the board for a reason we cannot name. */
  | { kind: "loss"; at: string; count: number }
  | { kind: "continent"; continentId: ContinentId; owner: number }
  | { kind: "card"; playerIndex: number }
  | { kind: "out"; playerIndex: number; forfeited: boolean }
  | { kind: "turn"; playerIndex: number };

function activeSeat(s: RoomSnapshot): number | null {
  return s.setup?.activePlayerIndex ?? s.playing?.activePlayerIndex ?? null;
}

function holdsContinent(ts: TerritoryPublicState, id: ContinentId): number {
  const ids = CONTINENT_TERRITORY_IDS[id];
  const owner = ts[ids[0]!]?.ownerIndex ?? -1;
  return owner >= 0 && ids.every((t) => ts[t]?.ownerIndex === owner) ? owner : -1;
}

/** Shortest route between two regions that stays on land held by `owner`. */
export function marchPath(ts: TerritoryPublicState, owner: number, from: string, to: string): string[] {
  const prev = new Map<string, string>();
  const seen = new Set([from]);
  const queue = [from];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (cur === to) {
      const path = [to];
      while (path[0] !== from) path.unshift(prev.get(path[0]!)!);
      return path;
    }
    for (const next of TERRITORY_BY_ID[cur]?.adjacency ?? []) {
      if (seen.has(next) || ts[next]?.ownerIndex !== owner) continue;
      seen.add(next);
      prev.set(next, cur);
      queue.push(next);
    }
  }
  return [from, to];
}

export function diffBoardMoves(prev: RoomSnapshot, next: RoomSnapshot): BoardMove[] {
  if (prev.phase === "lobby" || prev.phase === "ended" || next.phase === "lobby") return [];
  const moves: BoardMove[] = [];
  const a = prev.territoryState;
  const b = next.territoryState;
  const armies = (ts: TerritoryPublicState, id: string) => ts[id]?.armies ?? 0;
  const owner = (ts: TerritoryPublicState, id: string) => ts[id]?.ownerIndex ?? -1;
  const changed = new Set(
    TERRITORY_IDS.filter((id) => armies(a, id) !== armies(b, id) || owner(a, id) !== owner(b, id))
  );

  const lc = next.lastCombat;
  if (lc && changed.has(lc.fromTerritoryId)) {
    const { fromTerritoryId: from, toTerritoryId: to } = lc;
    const attacker = owner(b, from);
    if (lc.attackerRolls.length > 0) {
      const captured = owner(a, to) !== owner(b, to);
      moves.push({
        kind: "battle",
        from,
        to,
        attacker,
        defender: owner(a, to),
        attackerLoss: Math.max(0, armies(a, from) - armies(b, from) - (captured ? armies(b, to) : 0)),
        defenderLoss: captured ? armies(a, to) : Math.max(0, armies(a, to) - armies(b, to)),
        captured,
      });
    } else {
      moves.push({ kind: "march", path: [from, to], count: armies(b, to), owner: attacker });
    }
    changed.delete(from);
    changed.delete(to);
  }

  const down = [...changed].filter((id) => owner(a, id) === owner(b, id) && armies(b, id) < armies(a, id));
  const up = [...changed].filter((id) => owner(a, id) === owner(b, id) && armies(b, id) > armies(a, id));
  if (
    down.length === 1 &&
    up.length === 1 &&
    owner(b, down[0]!) === owner(b, up[0]!) &&
    armies(a, down[0]!) - armies(b, down[0]!) === armies(b, up[0]!) - armies(a, up[0]!)
  ) {
    const who = owner(b, up[0]!);
    moves.push({
      kind: "march",
      path: marchPath(b, who, down[0]!, up[0]!),
      count: armies(b, up[0]!) - armies(a, up[0]!),
      owner: who,
    });
    changed.delete(down[0]!);
    changed.delete(up[0]!);
  }

  for (const id of changed) {
    const delta = armies(b, id) - armies(a, id);
    if (owner(a, id) !== owner(b, id)) {
      if (owner(b, id) >= 0) moves.push({ kind: "claim", at: id, owner: owner(b, id) });
    } else if (delta > 0) {
      moves.push({ kind: "place", at: id, count: delta, owner: owner(b, id) });
    } else if (delta < 0) {
      moves.push({ kind: "loss", at: id, count: -delta });
    }
  }

  for (const id of CONTINENT_ID_ORDER) {
    const now = holdsContinent(b, id);
    if (now >= 0 && now !== holdsContinent(a, id)) moves.push({ kind: "continent", continentId: id, owner: now });
  }

  next.players.forEach((p, i) => {
    const before = prev.players[i]?.status;
    if (before !== p.status && (p.status === "eliminated" || p.status === "forfeited")) {
      moves.push({ kind: "out", playerIndex: i, forfeited: p.status === "forfeited" });
    }
    if ((next.cardCounts?.[i] ?? 0) > (prev.cardCounts?.[i] ?? 0)) {
      moves.push({ kind: "card", playerIndex: i });
    }
  });

  const seat = activeSeat(next);
  if (seat !== null && seat !== activeSeat(prev)) moves.push({ kind: "turn", playerIndex: seat });
  return moves;
}

/** The regions to look at to see a move happen, ending with where it lands. Moves by `except` are skipped. */
export function regionsToWatch(move: BoardMove, except: number | null = null): string[] {
  switch (move.kind) {
    case "claim":
    case "place":
      return move.owner === except ? [] : [move.at];
    case "march":
      return move.owner === except ? [] : [move.path[0]!, move.path[move.path.length - 1]!];
    case "battle":
      return move.attacker === except ? [] : [move.from, move.to];
    case "loss":
      return [move.at];
    default:
      return [];
  }
}

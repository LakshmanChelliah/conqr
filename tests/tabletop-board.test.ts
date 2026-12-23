import { describe, expect, it } from "vitest";
import { BOARD_SHAPES, SEA_LINKS } from "../src/data/board-shapes";
import { CONTINENT_TERRITORY_IDS, TERRITORY_BY_ID, TERRITORY_IDS } from "../src/data/risk-board";
import { diffBoardMoves, marchPath } from "../src/lib/board-moves";
import { captureOdds, formatCaptureOdds } from "../src/lib/capture-odds";
import type { LastCombat, PlayerPublic, RoomSnapshot } from "../src/types/game-room";

function player(i: number): PlayerPublic {
  return {
    connectionId: `c${i}`,
    playerIndex: i,
    colorIndex: i,
    displayName: `P${i}`,
    connectedAt: 0,
    status: "active",
    profileApplied: true,
  };
}

/** Seat 0 holds everything with 3 armies except the overrides. */
function board(
  over: Record<string, [owner: number, armies: number]> = {},
  extra: Partial<RoomSnapshot> = {}
): RoomSnapshot {
  return {
    roomId: "r",
    revision: 1,
    phase: "playing",
    hostConnectionId: null,
    players: [player(0), player(1)],
    territoryState: Object.fromEntries(
      TERRITORY_IDS.map((id) => {
        const o = over[id];
        return [id, o ? { ownerIndex: o[0], armies: o[1] } : { ownerIndex: 0, armies: 3 }];
      })
    ),
    playing: { activePlayerIndex: 0, subPhase: "attack", reinforcementsRemaining: 0, hasFortified: false },
    lastCombat: null,
    winnerIndex: null,
    ...extra,
  };
}

const combat = (from: string, to: string, over: Partial<LastCombat> = {}): LastCombat => ({
  attackerRolls: [6, 5, 2],
  defenderRolls: [4, 3],
  result: "",
  fromTerritoryId: from,
  toTerritoryId: to,
  ...over,
});

describe("board artwork", () => {
  it("has a tile for every region and nothing else", () => {
    expect(Object.keys(BOARD_SHAPES).sort()).toEqual([...TERRITORY_IDS].sort());
  });

  it("only draws sea routes between regions that are really adjacent", () => {
    for (const l of SEA_LINKS) expect(TERRITORY_BY_ID[l.a]!.adjacency).toContain(l.b);
  });
});

describe("captureOdds", () => {
  it("matches the single-die case worked out by hand", () => {
    expect(captureOdds(2, 1)).toBeCloseTo(15 / 36, 10);
  });

  it("is certain for empty land and impossible with one army", () => {
    expect(captureOdds(5, 0)).toBe(1);
    expect(captureOdds(1, 1)).toBe(0);
    expect(formatCaptureOdds(5, 0)).toBe("Free");
  });

  it("rises with attackers, falls with defenders, and survives huge stacks", () => {
    expect(captureOdds(8, 4)).toBeGreaterThan(captureOdds(6, 4));
    expect(captureOdds(8, 5)).toBeLessThan(captureOdds(8, 4));
    expect(captureOdds(400, 100)).toBeGreaterThan(0.99);
    expect(formatCaptureOdds(400, 1)).toBe("99%");
  });
});

describe("diffBoardMoves", () => {
  it("reads a reinforcement as armies placed", () => {
    expect(diffBoardMoves(board(), board({ brazil: [0, 5] }))).toEqual([
      { kind: "place", at: "brazil", count: 2, owner: 0 },
    ]);
  });

  it("reads losses on both sides of a battle", () => {
    const prev = board({ brazil: [1, 4] });
    const next = board({ brazil: [1, 3], north_africa: [0, 2] }, { lastCombat: combat("north_africa", "brazil") });
    expect(diffBoardMoves(prev, next)).toEqual([
      {
        kind: "battle",
        from: "north_africa",
        to: "brazil",
        attacker: 0,
        defender: 1,
        attackerLoss: 1,
        defenderLoss: 1,
        captured: false,
      },
    ]);
  });

  it("does not count armies that moved in as attacker losses", () => {
    const prev = board({ brazil: [1, 2], north_africa: [0, 9] });
    const next = board(
      { brazil: [0, 3], north_africa: [0, 5] },
      { lastCombat: combat("north_africa", "brazil", { captured: true, fromTurbo: true }) }
    );
    const moves = diffBoardMoves(prev, next);
    expect(moves[0]).toMatchObject({ kind: "battle", attackerLoss: 1, defenderLoss: 2, captured: true });
    expect(moves).toContainEqual({ kind: "continent", continentId: "south_america", owner: 0 });
  });

  it("does not replay the last battle when an unrelated snapshot arrives", () => {
    const lastCombat = combat("north_africa", "brazil");
    const s = board({ brazil: [1, 3] }, { lastCombat });
    expect(diffBoardMoves(s, { ...s, revision: 2 })).toEqual([]);
  });

  it("walks a fortify through friendly land only", () => {
    const prev = board({ egypt: [1, 1] });
    const next = board({ egypt: [1, 1], north_africa: [0, 1], east_africa: [0, 5] });
    const [move] = diffBoardMoves(prev, next);
    expect(move).toMatchObject({ kind: "march", count: 2, owner: 0 });
    expect(marchPath(board({ congo: [1, 1] }).territoryState, 0, "north_africa", "south_africa")).not.toContain("congo");
  });

  it("reads claims, knockouts, new cards, and turn changes", () => {
    const prev = board({ alaska: [-1, 0] }, { phase: "setupClaim", cardCounts: [0, 0] });
    const next = board({ alaska: [1, 1] }, { phase: "setupClaim", cardCounts: [1, 0] });
    next.players = [player(0), { ...player(1), status: "eliminated" }];
    next.playing = { ...next.playing!, activePlayerIndex: 1 };
    expect(diffBoardMoves(prev, next)).toEqual([
      { kind: "claim", at: "alaska", owner: 1 },
      { kind: "card", playerIndex: 0 },
      { kind: "out", playerIndex: 1, forfeited: false },
      { kind: "turn", playerIndex: 1 },
    ]);
    expect(CONTINENT_TERRITORY_IDS.south_america).toHaveLength(4);
  });
});

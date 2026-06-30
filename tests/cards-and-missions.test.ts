/**
 * Unit tests for the Risk-cards + mission win-condition layer added in PR4.
 *
 * These cover the pure helpers in `party/cards.ts` and `party/missions.ts`
 * (set validity, bonus schedules, deck construction, deterministic shuffles,
 * mission dealing constraints, and per-kind win predicates) plus the
 * engine-level integration on `party/risk-engine.ts` (forced trade gate,
 * `tryTradeCards` bonus + classic territory +2, capture-driven card draw at
 * end of attack, elimination hand transfer, and the missions win check
 * running inside `finalizePlayingSession`).
 */
import { describe, expect, it } from "vitest";
import {
  buildDeck,
  FORCED_TRADE_HAND_SIZE,
  mustForceTrade,
  setBonus,
  shuffleInPlace,
  symbolForTerritory,
  validateSet,
} from "../party/cards";
import {
  dealMissions,
  missionAchieved,
} from "../party/missions";
import { mulberry32 } from "../party/rng";
import {
  applyGameMessage,
  emptyTerritoryState,
  finalizePlayingSession,
  tryAttack,
  tryDeployReinforcement,
  tryEndAttacks,
  tryStartGame,
  tryTurboAttack,
  type GameSession,
  type InternalPlayer,
  type LobbyRow,
} from "../party/risk-engine";
import {
  CONTINENT_TERRITORY_IDS,
  TERRITORY_BY_ID,
  TERRITORY_IDS,
} from "../src/data/risk-board";
import {
  DEFAULT_GAME_LOBBY_SETTINGS,
  lobbySettingsToGameRules,
  type Card,
  type GameLobbySettings,
  type Mission,
  type TerritoryPublicState,
} from "../src/types/game-room";

const HOST_CONN = "host-conn";
const CONN = (i: number) => `conn-${i}`;
const TOKEN = (i: number) => `token-${i}`;

function lobbyOfSize(n: number): LobbyRow[] {
  return Array.from({ length: n }, (_, i) => ({
    connectionId: i === 0 ? HOST_CONN : CONN(i),
    connectedAt: 1_000 + i,
    displayName: `P${i + 1}`,
    colorIndex: i,
    profileApplied: true,
  }));
}

const ANCHOR_TERRITORIES = ["madagascar", "japan", "iceland", "argentina", "great_britain", "new_guinea"];

/**
 * Build a playing-phase session for direct manipulation. Same shape as the
 * helper in `risk-engine.test.ts`; duplicated here so the two suites stay
 * independent. Players without explicit territories receive an "anchor" so
 * sole-survivor checks don't end the match unexpectedly.
 */
function buildPlaying(
  players: number,
  ownerMap: Record<string, { ownerIndex: number; armies: number }>,
  overrides: Partial<GameLobbySettings> = {}
): GameSession {
  const ts = emptyTerritoryState();
  const seen = new Set<string>();
  for (const id of TERRITORY_IDS) {
    const o = ownerMap[id];
    if (o) {
      ts[id] = { ownerIndex: o.ownerIndex, armies: o.armies };
      seen.add(id);
    }
  }
  const explicitlyOwning = new Set<number>();
  for (const v of Object.values(ownerMap)) {
    if (v.ownerIndex >= 0) explicitlyOwning.add(v.ownerIndex);
  }
  let anchorIdx = 0;
  for (let i = 0; i < players; i++) {
    if (explicitlyOwning.has(i)) continue;
    while (anchorIdx < ANCHOR_TERRITORIES.length && seen.has(ANCHOR_TERRITORIES[anchorIdx]!)) {
      anchorIdx += 1;
    }
    if (anchorIdx >= ANCHOR_TERRITORIES.length) break;
    const anchor = ANCHOR_TERRITORIES[anchorIdx]!;
    ts[anchor] = { ownerIndex: i, armies: 1 };
    seen.add(anchor);
    anchorIdx += 1;
  }
  const rules = lobbySettingsToGameRules({ ...DEFAULT_GAME_LOBBY_SETTINGS, ...overrides });
  const internalPlayers: InternalPlayer[] = Array.from({ length: players }, (_, i) => ({
    connectionId: i === 0 ? HOST_CONN : CONN(i),
    playerIndex: i,
    colorIndex: i,
    displayName: `P${i + 1}`,
    connectedAt: 1_000 + i,
    status: "active",
    resumeToken: TOKEN(i),
  }));

  return {
    roomId: "room",
    phase: "playing",
    hostConnectionId: HOST_CONN,
    players: internalPlayers,
    eliminationSeq: 0,
    gameRules: rules,
    territoryState: ts,
    playing: {
      activePlayerIndex: 0,
      subPhase: "attack",
      reinforcementsRemaining: 0,
      hasFortified: false,
      capturesTowardSpinBonus: 0,
      earnedCardThisTurn: false,
    },
    lastCombat: null,
    winnerIndex: null,
    spinCreditNextTurn: Array(players).fill(false),
    /** Fresh dice cursor per fixture so retried tests see independent rolls. */
    matchSeed: Math.floor(Math.random() * 0xffffffff) >>> 0,
    diceCursor: Math.floor(Math.random() * 0xffffffff) >>> 0,
    matchStats: {
      capturesByPlayer: Array(players).fill(0),
      battlesByPlayer: Array(players).fill(0),
      attackerLossesByPlayer: Array(players).fill(0),
      defenderLossesByPlayer: Array(players).fill(0),
      cardsTradedByPlayer: Array(players).fill(0),
    },
    ...(rules.cardsEnabled
      ? {
          deck: [],
          discard: [],
          hands: Array.from({ length: players }, () => []),
          setsTradedCount: 0,
        }
      : {}),
  };
}

/** Convenience: make a fake territory card with explicit symbol. */
function tcard(territoryId: string, symbol: "infantry" | "cavalry" | "artillery"): Card {
  return { id: `t:${territoryId}`, kind: "territory", territoryId, symbol };
}

function wcard(id = "w:1"): Card {
  return { id, kind: "wild", symbol: "wild" };
}

describe("buildDeck + symbolForTerritory", () => {
  it("builds 44 cards: 42 territory + 2 wild", () => {
    const deck = buildDeck();
    expect(deck.length).toBe(44);
    const territories = deck.filter((c) => c.kind === "territory");
    const wilds = deck.filter((c) => c.kind === "wild");
    expect(territories.length).toBe(42);
    expect(wilds.length).toBe(2);
    /** Every territory in the board must appear exactly once. */
    const tids = new Set(
      territories.map((c) => (c.kind === "territory" ? c.territoryId : ""))
    );
    expect(tids.size).toBe(42);
    for (const tid of TERRITORY_IDS) expect(tids.has(tid)).toBe(true);
  });

  it("assigns one of three symbols deterministically per territory id", () => {
    const first = symbolForTerritory("ural");
    const second = symbolForTerritory("ural");
    expect(first).toBe(second);
    /** Distribution should not collapse to a single symbol across 42 ids. */
    const symbols = new Set(TERRITORY_IDS.map((tid) => symbolForTerritory(tid)));
    expect(symbols.size).toBe(3);
  });
});

describe("shuffleInPlace", () => {
  it("is deterministic for the same RNG seed", () => {
    const a = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const b = [...a];
    shuffleInPlace(a, mulberry32(42));
    shuffleInPlace(b, mulberry32(42));
    expect(a).toEqual(b);
  });

  it("produces a permutation (no losses, no dupes)", () => {
    const arr = Array.from({ length: 20 }, (_, i) => i);
    const orig = [...arr];
    shuffleInPlace(arr, mulberry32(7));
    expect([...arr].sort((a, b) => a - b)).toEqual(orig.sort((a, b) => a - b));
  });
});

describe("validateSet", () => {
  it("accepts three identical non-wild symbols", () => {
    const v = validateSet([
      tcard("ural", "infantry"),
      tcard("siberia", "infantry"),
      tcard("japan", "infantry"),
    ]);
    expect(v.ok).toBe(true);
  });

  it("accepts one of each non-wild symbol", () => {
    const v = validateSet([
      tcard("ural", "infantry"),
      tcard("siberia", "cavalry"),
      tcard("japan", "artillery"),
    ]);
    expect(v.ok).toBe(true);
  });

  it("accepts two same-symbol non-wilds + a wild", () => {
    const v = validateSet([
      tcard("ural", "infantry"),
      tcard("siberia", "infantry"),
      wcard(),
    ]);
    expect(v.ok).toBe(true);
  });

  it("accepts one non-wild + two wilds (treated as 'all same')", () => {
    const v = validateSet([
      tcard("ural", "infantry"),
      wcard("w:1"),
      wcard("w:2"),
    ]);
    expect(v.ok).toBe(true);
  });

  it("accepts three wilds", () => {
    const v = validateSet([wcard("w:1"), wcard("w:2"), wcard("w:3")]);
    expect(v.ok).toBe(true);
  });

  it("rejects two different non-wilds + a wild", () => {
    const v = validateSet([
      tcard("ural", "infantry"),
      tcard("siberia", "cavalry"),
      wcard(),
    ]);
    expect(v.ok).toBe(false);
  });

  it("rejects two of the same non-wild + a third non-matching non-wild", () => {
    const v = validateSet([
      tcard("ural", "infantry"),
      tcard("siberia", "infantry"),
      tcard("japan", "cavalry"),
    ]);
    expect(v.ok).toBe(false);
  });

  it("rejects when fewer or more than 3 cards", () => {
    const two = validateSet([tcard("ural", "infantry"), tcard("siberia", "infantry")]);
    expect(two.ok).toBe(false);
    const four = validateSet([
      tcard("ural", "infantry"),
      tcard("siberia", "infantry"),
      tcard("japan", "infantry"),
      tcard("mongolia", "infantry"),
    ]);
    expect(four.ok).toBe(false);
  });

  it("rejects duplicate card ids in the same set", () => {
    const dup = validateSet([
      tcard("ural", "infantry"),
      tcard("ural", "infantry"),
      tcard("japan", "infantry"),
    ]);
    expect(dup.ok).toBe(false);
  });
});

describe("setBonus", () => {
  it("follows the classic 4-6-8-10-12-15 ramp then +5 per trade", () => {
    expect(setBonus("classic", 0)).toBe(4);
    expect(setBonus("classic", 1)).toBe(6);
    expect(setBonus("classic", 2)).toBe(8);
    expect(setBonus("classic", 3)).toBe(10);
    expect(setBonus("classic", 4)).toBe(12);
    expect(setBonus("classic", 5)).toBe(15);
    expect(setBonus("classic", 6)).toBe(20);
    expect(setBonus("classic", 7)).toBe(25);
    expect(setBonus("classic", 12)).toBe(50);
  });

  it("uses a flat 8 for every trade in fixed mode", () => {
    for (let i = 0; i < 8; i++) expect(setBonus("fixed", i)).toBe(8);
  });
});

describe("mustForceTrade", () => {
  it(`forces a trade only at ≥ ${FORCED_TRADE_HAND_SIZE} cards`, () => {
    expect(mustForceTrade(0)).toBe(false);
    expect(mustForceTrade(FORCED_TRADE_HAND_SIZE - 1)).toBe(false);
    expect(mustForceTrade(FORCED_TRADE_HAND_SIZE)).toBe(true);
    expect(mustForceTrade(FORCED_TRADE_HAND_SIZE + 1)).toBe(true);
  });
});

describe("dealMissions", () => {
  it("returns one mission per player and is deterministic with a fixed seed", () => {
    const a = dealMissions(4, mulberry32(7));
    const b = dealMissions(4, mulberry32(7));
    expect(a.length).toBe(4);
    expect(b.length).toBe(4);
    expect(a).toEqual(b);
  });

  it("omits eliminate_seat for 2-player matches", () => {
    for (let seed = 1; seed < 20; seed++) {
      const ms = dealMissions(2, mulberry32(seed));
      expect(ms.length).toBe(2);
      for (const m of ms) expect(m.kind).not.toBe("eliminate_seat");
    }
  });

  it("never assigns two eliminate_seat missions targeting the same seat (≥3 players)", () => {
    for (let seed = 1; seed < 25; seed++) {
      const ms = dealMissions(5, mulberry32(seed));
      const targets = ms
        .filter((m) => m.kind === "eliminate_seat")
        .map((m) => (m as Extract<Mission, { kind: "eliminate_seat" }>).targetPlayerIndex);
      expect(new Set(targets).size).toBe(targets.length);
    }
  });

  it("never assigns a player to eliminate themselves", () => {
    for (let seed = 1; seed < 30; seed++) {
      const ms = dealMissions(6, mulberry32(seed));
      ms.forEach((m, i) => {
        if (m.kind !== "eliminate_seat") return;
        expect(m.targetPlayerIndex).not.toBe(i);
      });
    }
  });
});

describe("missionAchieved", () => {
  function tsWith(map: Record<string, { ownerIndex: number; armies: number }>): TerritoryPublicState {
    const ts = emptyTerritoryState();
    for (const [id, v] of Object.entries(map)) ts[id] = v;
    return ts;
  }
  function fillContinentFor(playerIndex: number, continent: keyof typeof CONTINENT_TERRITORY_IDS) {
    const map: Record<string, { ownerIndex: number; armies: number }> = {};
    for (const id of CONTINENT_TERRITORY_IDS[continent]) {
      map[id] = { ownerIndex: playerIndex, armies: 1 };
    }
    return map;
  }
  function fillTerritories(playerIndex: number, ids: string[], armies = 1) {
    const map: Record<string, { ownerIndex: number; armies: number }> = {};
    for (const id of ids) map[id] = { ownerIndex: playerIndex, armies };
    return map;
  }

  const stillAlive = () => false; // no one is out

  it("hold_two_continents — true only when both are fully owned", () => {
    const m: Mission = {
      id: "m:0",
      kind: "hold_two_continents",
      continents: ["south_america", "australia"],
    };
    const partial = tsWith(fillContinentFor(0, "south_america"));
    expect(missionAchieved(m, 0, partial, stillAlive)).toBe(false);
    const both = tsWith({
      ...fillContinentFor(0, "south_america"),
      ...fillContinentFor(0, "australia"),
    });
    expect(missionAchieved(m, 0, both, stillAlive)).toBe(true);
  });

  it("hold_two_continents_plus_one — needs two named + any other continent", () => {
    const m: Mission = {
      id: "m:0",
      kind: "hold_two_continents_plus_one",
      continents: ["south_america", "australia"],
    };
    const both = tsWith({
      ...fillContinentFor(0, "south_america"),
      ...fillContinentFor(0, "australia"),
    });
    expect(missionAchieved(m, 0, both, stillAlive)).toBe(false);

    const both_plus_africa = tsWith({
      ...fillContinentFor(0, "south_america"),
      ...fillContinentFor(0, "australia"),
      ...fillContinentFor(0, "africa"),
    });
    expect(missionAchieved(m, 0, both_plus_africa, stillAlive)).toBe(true);
  });

  it("hold_24_territories — true at exactly 24", () => {
    const m: Mission = { id: "m:0", kind: "hold_24_territories" };
    const own23 = tsWith(fillTerritories(0, TERRITORY_IDS.slice(0, 23)));
    expect(missionAchieved(m, 0, own23, stillAlive)).toBe(false);
    const own24 = tsWith(fillTerritories(0, TERRITORY_IDS.slice(0, 24)));
    expect(missionAchieved(m, 0, own24, stillAlive)).toBe(true);
  });

  it("hold_18_territories_two_armies — requires 2+ armies on each of 18", () => {
    const m: Mission = { id: "m:0", kind: "hold_18_territories_two_armies" };
    const eighteen_with_one_army = tsWith(fillTerritories(0, TERRITORY_IDS.slice(0, 18), 1));
    expect(missionAchieved(m, 0, eighteen_with_one_army, stillAlive)).toBe(false);
    const eighteen_with_two = tsWith(fillTerritories(0, TERRITORY_IDS.slice(0, 18), 2));
    expect(missionAchieved(m, 0, eighteen_with_two, stillAlive)).toBe(true);
  });

  it("eliminate_seat — only when target is reported out", () => {
    const m: Mission = { id: "m:0", kind: "eliminate_seat", targetPlayerIndex: 2 };
    const ts = tsWith({});
    expect(missionAchieved(m, 0, ts, (idx) => idx === 1)).toBe(false);
    expect(missionAchieved(m, 0, ts, (idx) => idx === 2)).toBe(true);
  });

  it("hold_three_continents — true at exactly three full continents", () => {
    const m: Mission = { id: "m:0", kind: "hold_three_continents" };
    const two = tsWith({
      ...fillContinentFor(0, "south_america"),
      ...fillContinentFor(0, "australia"),
    });
    expect(missionAchieved(m, 0, two, stillAlive)).toBe(false);

    const three = tsWith({
      ...fillContinentFor(0, "south_america"),
      ...fillContinentFor(0, "australia"),
      ...fillContinentFor(0, "africa"),
    });
    expect(missionAchieved(m, 0, three, stillAlive)).toBe(true);
  });
});

describe("tryStartGame — cards + missions integration", () => {
  it("initialises a 44-card shuffled deck, empty discards, and empty hands when cards on", () => {
    const r = tryStartGame("room", HOST_CONN, lobbyOfSize(3), {
      ...DEFAULT_GAME_LOBBY_SETTINGS,
      cardsEnabled: true,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.deck?.length).toBe(44);
    expect(r.session.discard?.length).toBe(0);
    expect(r.session.hands?.length).toBe(3);
    for (const h of r.session.hands!) expect(h.length).toBe(0);
    expect(r.session.setsTradedCount).toBe(0);
  });

  it("omits deck/hands when cards are disabled", () => {
    const r = tryStartGame("room", HOST_CONN, lobbyOfSize(2), {
      ...DEFAULT_GAME_LOBBY_SETTINGS,
      cardsEnabled: false,
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.deck).toBeUndefined();
    expect(r.session.hands).toBeUndefined();
    expect(r.session.setsTradedCount).toBeUndefined();
  });

  it("deals one mission per player when winCondition is missions", () => {
    const r = tryStartGame("room", HOST_CONN, lobbyOfSize(4), {
      ...DEFAULT_GAME_LOBBY_SETTINGS,
      winCondition: "missions",
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.missions?.length).toBe(4);
  });

  it("does not deal missions when winCondition is domination", () => {
    const r = tryStartGame("room", HOST_CONN, lobbyOfSize(3), {
      ...DEFAULT_GAME_LOBBY_SETTINGS,
      winCondition: "domination",
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.missions).toBeUndefined();
  });
});

describe("forced trade gate — tryDeployReinforcement", () => {
  it("rejects deployment when the active player's hand is ≥ 5 (cards on)", () => {
    const s = buildPlaying(2, { ural: { ownerIndex: 0, armies: 1 } });
    s.playing!.subPhase = "reinforce";
    s.playing!.reinforcementsRemaining = 3;
    s.hands = [
      [
        tcard("ural", "infantry"),
        tcard("siberia", "cavalry"),
        tcard("japan", "artillery"),
        tcard("mongolia", "infantry"),
        tcard("china", "cavalry"),
      ],
      [],
    ];
    const r = tryDeployReinforcement(s, HOST_CONN, "ural", 1);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reason.toLowerCase()).toContain("trade");
  });

  it("allows deployment with ≤ 4 cards in hand", () => {
    const s = buildPlaying(2, { ural: { ownerIndex: 0, armies: 1 } });
    s.playing!.subPhase = "reinforce";
    s.playing!.reinforcementsRemaining = 3;
    s.hands = [
      [
        tcard("ural", "infantry"),
        tcard("siberia", "cavalry"),
        tcard("japan", "artillery"),
        tcard("mongolia", "infantry"),
      ],
      [],
    ];
    const r = tryDeployReinforcement(s, HOST_CONN, "ural", 1);
    expect(r.ok).toBe(true);
  });

  it("does not gate deployment when cards are disabled", () => {
    const s = buildPlaying(
      2,
      { ural: { ownerIndex: 0, armies: 1 } },
      { cardsEnabled: false }
    );
    s.playing!.subPhase = "reinforce";
    s.playing!.reinforcementsRemaining = 3;
    const r = tryDeployReinforcement(s, HOST_CONN, "ural", 1);
    expect(r.ok).toBe(true);
  });
});

describe("tryTradeCards", () => {
  it("rejects when sub-phase is fortify", () => {
    const s = buildPlaying(2, { ural: { ownerIndex: 0, armies: 1 } });
    s.playing!.subPhase = "fortify";
    s.hands = [
      [
        tcard("ural", "infantry"),
        tcard("siberia", "infantry"),
        tcard("japan", "infantry"),
      ],
      [],
    ];
    const r = applyGameMessage(s, HOST_CONN, {
      type: "tradeCards",
      cardIds: ["t:ural", "t:siberia", "t:japan"],
    });
    expect(r.ok).toBe(false);
  });

  it("awards the classic 4-army bonus on the first trade", () => {
    const s = buildPlaying(2, { ural: { ownerIndex: 0, armies: 3 } });
    s.playing!.subPhase = "reinforce";
    s.playing!.reinforcementsRemaining = 0;
    s.hands = [
      [
        tcard("ural", "infantry"),
        tcard("siberia", "infantry"),
        tcard("japan", "infantry"),
      ],
      [],
    ];
    const r = applyGameMessage(s, HOST_CONN, {
      type: "tradeCards",
      cardIds: ["t:ural", "t:siberia", "t:japan"],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.playing?.reinforcementsRemaining).toBe(4);
    expect(r.session.setsTradedCount).toBe(1);
    expect(r.session.hands?.[0].length).toBe(0);
    expect(r.session.discard?.length).toBe(3);
    /** matchStats: cardsTradedByPlayer bumps for the trading seat only. */
    expect(r.session.matchStats.cardsTradedByPlayer).toEqual([1, 0]);
  });

  it("adds the classic +2 to an owned territory pictured on a traded card", () => {
    const s = buildPlaying(2, { ural: { ownerIndex: 0, armies: 3 } });
    s.playing!.subPhase = "reinforce";
    s.playing!.reinforcementsRemaining = 0;
    /** Ural is owned by player 0; the +2 should land on ural after the trade. */
    s.hands = [
      [
        tcard("ural", "infantry"),
        tcard("siberia", "cavalry"),
        tcard("japan", "artillery"),
      ],
      [],
    ];
    const r = applyGameMessage(s, HOST_CONN, {
      type: "tradeCards",
      cardIds: ["t:ural", "t:siberia", "t:japan"],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.territoryState.ural.armies).toBe(5);
  });

  it("uses the fixed-8 bonus when cardSetMode is fixed (no +2 bonus)", () => {
    const s = buildPlaying(
      2,
      { ural: { ownerIndex: 0, armies: 3 } },
      { cardSetMode: "fixed" }
    );
    s.playing!.subPhase = "reinforce";
    s.playing!.reinforcementsRemaining = 0;
    s.hands = [
      [
        tcard("ural", "infantry"),
        tcard("siberia", "cavalry"),
        tcard("japan", "artillery"),
      ],
      [],
    ];
    const r = applyGameMessage(s, HOST_CONN, {
      type: "tradeCards",
      cardIds: ["t:ural", "t:siberia", "t:japan"],
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.playing?.reinforcementsRemaining).toBe(8);
    /** Fixed mode never grants the territory +2 even if the card matches an owned territory. */
    expect(r.session.territoryState.ural.armies).toBe(3);
  });

  it("rejects an invalid set", () => {
    const s = buildPlaying(2, { ural: { ownerIndex: 0, armies: 3 } });
    s.playing!.subPhase = "reinforce";
    s.hands = [
      [
        tcard("ural", "infantry"),
        tcard("siberia", "infantry"),
        tcard("japan", "cavalry"),
      ],
      [],
    ];
    const r = applyGameMessage(s, HOST_CONN, {
      type: "tradeCards",
      cardIds: ["t:ural", "t:siberia", "t:japan"],
    });
    expect(r.ok).toBe(false);
  });
});

describe("end-of-attack card draw", () => {
  it("does not draw when the player captured nothing this turn", () => {
    const s = buildPlaying(2, { ural: { ownerIndex: 0, armies: 3 } });
    s.playing!.subPhase = "attack";
    s.deck = [tcard("siberia", "cavalry")];
    s.hands = [[], []];
    const r = tryEndAttacks(s, HOST_CONN);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.hands?.[0].length).toBe(0);
    expect(r.session.deck?.length).toBe(1);
  });

  it("draws one card when the player captured at least once this turn", () => {
    const s = buildPlaying(2, { ural: { ownerIndex: 0, armies: 3 } });
    s.playing!.subPhase = "attack";
    s.playing!.earnedCardThisTurn = true;
    const top = tcard("siberia", "cavalry");
    s.deck = [top];
    s.hands = [[], []];
    const r = tryEndAttacks(s, HOST_CONN);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.hands?.[0].length).toBe(1);
    expect(r.session.hands?.[0][0]?.id).toBe(top.id);
    expect(r.session.deck?.length).toBe(0);
    /** flag should reset for the next turn. */
    expect(r.session.playing?.earnedCardThisTurn).toBe(false);
  });

  it("reshuffles the discard pile into the deck when the deck is empty", () => {
    const s = buildPlaying(2, { ural: { ownerIndex: 0, armies: 3 } });
    s.playing!.subPhase = "attack";
    s.playing!.earnedCardThisTurn = true;
    s.matchSeed = 1;
    s.deck = [];
    s.discard = [tcard("siberia", "cavalry"), tcard("japan", "artillery")];
    s.hands = [[], []];
    const r = tryEndAttacks(s, HOST_CONN);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.hands?.[0].length).toBe(1);
    expect(r.session.discard?.length).toBe(0);
    /** Two cards reshuffled, one drawn → one remaining on deck. */
    expect(r.session.deck?.length).toBe(1);
  });

  it("flips earnedCardThisTurn on once an unclaimed region is taken", () => {
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 5 },
      siberia: { ownerIndex: -1, armies: 0 },
    });
    const r = tryAttack(s, HOST_CONN, "ural", "siberia");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.playing?.earnedCardThisTurn).toBe(true);
  });
});

describe("eliminated-by-attack hand transfer", () => {
  it("moves the victim's entire hand to the attacker when their last territory is taken", () => {
    /**
     * Player 0 attacks player 1's only territory (siberia) from ural with
     * overwhelming force. Player 1 also has an out-of-the-way card hand
     * which must transfer to player 0 once they're eliminated.
     */
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 100 },
      siberia: { ownerIndex: 1, armies: 1 },
    });
    s.hands = [
      [tcard("ural", "infantry")],
      [tcard("mongolia", "cavalry"), tcard("japan", "artillery")],
    ];

    const r = tryTurboAttack(s, HOST_CONN, "ural", "siberia");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    /** Turbo loops until pendingCapture or attacker is exhausted. We started
     * with 100 vs 1, so capture is overwhelmingly likely on the first round. */
    expect(r.session.lastCombat?.captured).toBe(true);
    /** Victim's hand transferred wholly to attacker. */
    expect(r.session.hands?.[0].length).toBe(3);
    expect(r.session.hands?.[1].length).toBe(0);
  });
});

describe("finalizePlayingSession + missions win check", () => {
  it("ends the match when the active player's mission is achieved", () => {
    const s = buildPlaying(3, {}, { winCondition: "missions" });
    /** Hand player 0 all of South America to satisfy hold_two_continents on SA + Australia. */
    const ts: TerritoryPublicState = { ...s.territoryState };
    for (const id of CONTINENT_TERRITORY_IDS.south_america) ts[id] = { ownerIndex: 0, armies: 1 };
    for (const id of CONTINENT_TERRITORY_IDS.australia) ts[id] = { ownerIndex: 0, armies: 1 };
    const next: GameSession = {
      ...s,
      territoryState: ts,
      missions: [
        {
          id: "m:0",
          kind: "hold_two_continents",
          continents: ["south_america", "australia"],
        },
        { id: "m:1", kind: "hold_24_territories" },
        { id: "m:2", kind: "hold_three_continents" },
      ],
    };
    const fin = finalizePlayingSession(next);
    expect(fin.phase).toBe("ended");
    expect(fin.winnerIndex).toBe(0);
  });

  it("does not end on missions when cards-only domination/sole-survivor still applies", () => {
    /**
     * No one's mission is met; no one else has been eliminated; still
     * playing. Verifies the mission check is a strict predicate, not an
     * inadvertent terminator.
     */
    const s = buildPlaying(3, {
      ural: { ownerIndex: 0, armies: 2 },
      siberia: { ownerIndex: 1, armies: 2 },
      argentina: { ownerIndex: 2, armies: 2 },
    }, { winCondition: "missions" });
    const next: GameSession = {
      ...s,
      missions: [
        { id: "m:0", kind: "hold_24_territories" },
        { id: "m:1", kind: "hold_24_territories" },
        { id: "m:2", kind: "hold_24_territories" },
      ],
    };
    const fin = finalizePlayingSession(next);
    expect(fin.phase).toBe("playing");
    expect(fin.winnerIndex).toBeNull();
  });

  it("missions take priority over domination check ordering: missions check first", () => {
    /**
     * Construct a board where the active player owns every territory
     * (would trigger domination) but also their mission is true. With
     * missions on, the mission win should fire; either outcome ends the
     * match for player 0, but missions-runs-first is the documented
     * iteration order.
     */
    const s = buildPlaying(3, {}, { winCondition: "missions" });
    const ts: TerritoryPublicState = { ...s.territoryState };
    for (const id of TERRITORY_IDS) ts[id] = { ownerIndex: 0, armies: 1 };
    const next: GameSession = {
      ...s,
      territoryState: ts,
      missions: [
        { id: "m:0", kind: "hold_24_territories" },
        { id: "m:1", kind: "hold_24_territories" },
        { id: "m:2", kind: "hold_24_territories" },
      ],
    };
    const fin = finalizePlayingSession(next);
    expect(fin.phase).toBe("ended");
    expect(fin.winnerIndex).toBe(0);
  });
});

/** Sanity: territory_by_id must include every continent territory listed in the index. */
describe("test data sanity", () => {
  it("all continent_territory_ids resolve to real territories", () => {
    for (const ids of Object.values(CONTINENT_TERRITORY_IDS)) {
      for (const id of ids) expect(TERRITORY_BY_ID[id]).toBeDefined();
    }
  });
});

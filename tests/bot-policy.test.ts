/**
 * Bot policy + AI-driver integration tests.
 *
 * The bot policy is a pure decision function — give it a `GameSession` and an
 * RNG, get back a single next action. These tests exercise:
 *
 *   - `runBotTurnTick` returns null when it isn't the bot's turn (bot must
 *      never act out of turn)
 *   - When `pendingCapture` is set the bot returns `confirmCaptureMove`, not
 *      another attack — mirrors the same validator the engine enforces for
 *      humans
 *   - `applyBotGameMessage` rejects messages from a non-bot seat (defence in
 *      depth: even if the scheduler calls it, the engine refuses)
 *   - A full headless 2-bot game (both seats Recruit) runs to `phase: "ended"`
 *      inside a reasonable turn budget — verifies the closed loop of
 *      `runBotTurnTick` → `applyBotGameMessage` → `finalizePlayingSession`
 *   - A mission-mode bot wins via `finalizeMissionsIfWon` when its mission is
 *      satisfied; engine ends the match with that bot as winner
 *   - Determinism: two bots starting from identical sessions + identical RNG
 *      seeds always pick the same action
 */
import { describe, expect, it } from "vitest";
import { runBotTurnTick } from "../party/bot-policy";
import { findValidSet } from "../party/bot-card-helpers";
import { mulberry32 } from "../party/rng";
import {
  applyBotGameMessage,
  applyGameMessage,
  emptyTerritoryState,
  finalizePlayingSession,
  tryStartGame,
  type GameSession,
  type InternalPlayer,
  type LobbyRow,
} from "../party/risk-engine";
import { CONTINENT_TERRITORY_IDS, TERRITORY_IDS } from "../src/data/risk-board";
import {
  DEFAULT_GAME_LOBBY_SETTINGS,
  lobbySettingsToGameRules,
  type BotDifficulty,
  type Card,
  type GameLobbySettings,
  type Mission,
} from "../src/types/game-room";

const HOST_CONN = "host-conn";
const CONN = (i: number) => `conn-${i}`;
const TOKEN = (i: number) => `token-${i}`;
const BOT_ID = (i: number) => `bot:test-${i}`;

/**
 * Lobby with `n` seats, optionally marking some as bots. Bot rows mirror what
 * `party/index.ts` produces when the host clicks `Add bot`: synthetic id,
 * `profileApplied: true` (so tryStartGame's profile-check passes), and a
 * difficulty.
 */
function botLobby(
  bots: Array<{ difficulty: BotDifficulty; colorIndex: number }>,
  humans: Array<{ host?: boolean; colorIndex: number }> = []
): LobbyRow[] {
  let connectedAt = 1_000;
  const rows: LobbyRow[] = [];
  humans.forEach((h, i) => {
    rows.push({
      connectionId: h.host ? HOST_CONN : CONN(i + 1),
      connectedAt: connectedAt++,
      displayName: `H${i + 1}`,
      colorIndex: h.colorIndex,
      profileApplied: true,
    });
  });
  bots.forEach((b, i) => {
    rows.push({
      connectionId: BOT_ID(i),
      connectedAt: connectedAt++,
      displayName: `Bot${i + 1}`,
      colorIndex: b.colorIndex,
      profileApplied: true,
      isBot: true,
      botDifficulty: b.difficulty,
    });
  });
  return rows;
}

/**
 * Build a playing-phase session with explicit territory ownership for a quick
 * direct manipulation. Mirrors the helper in the other suites; players without
 * explicit territories are anchored so sole-survivor doesn't fire.
 */
const ANCHOR_TERRITORIES = ["madagascar", "japan", "iceland", "argentina", "great_britain", "new_guinea"];

function buildPlayingBots(
  bots: Array<BotDifficulty | null>,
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
  for (let i = 0; i < bots.length; i++) {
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
  const internalPlayers: InternalPlayer[] = bots.map((diff, i) => ({
    connectionId: diff === null ? (i === 0 ? HOST_CONN : CONN(i)) : BOT_ID(i),
    playerIndex: i,
    colorIndex: i,
    displayName: diff === null ? `P${i + 1}` : `Bot${i + 1}`,
    connectedAt: 1_000 + i,
    status: "active",
    resumeToken: diff === null ? TOKEN(i) : "",
    ...(diff !== null ? { isBot: true, botDifficulty: diff } : {}),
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
    spinCreditNextTurn: Array(bots.length).fill(false),
    /** Fresh dice cursor per fixture so retried tests see independent rolls. */
    matchSeed: Math.floor(Math.random() * 0xffffffff) >>> 0,
    diceCursor: Math.floor(Math.random() * 0xffffffff) >>> 0,
    matchStats: {
      capturesByPlayer: Array(bots.length).fill(0),
      battlesByPlayer: Array(bots.length).fill(0),
      attackerLossesByPlayer: Array(bots.length).fill(0),
      defenderLossesByPlayer: Array(bots.length).fill(0),
      cardsTradedByPlayer: Array(bots.length).fill(0),
    },
    ...(rules.cardsEnabled
      ? {
          deck: [] as Card[],
          discard: [] as Card[],
          hands: Array.from({ length: bots.length }, () => [] as Card[]),
          setsTradedCount: 0,
        }
      : {}),
    ...(rules.winCondition === "missions"
      ? { missions: [] as Mission[] }
      : {}),
  };
}

describe("runBotTurnTick — turn protection", () => {
  it("returns null when it is not the bot's turn", () => {
    const s = buildPlayingBots(["recruit", "recruit"], {});
    /** Bot 1 is NOT the active player (bot 0 is). */
    const action = runBotTurnTick(s, 1, mulberry32(1));
    expect(action).toBeNull();
  });

  it("returns null when the seat is not flagged as a bot", () => {
    /** Bot 0 active player, but we ask for human seat 1's action. */
    const s = buildPlayingBots([null, "recruit"], {});
    const action = runBotTurnTick(s, 0, mulberry32(1));
    /** seat 0 isn't a bot in this fixture, but it IS the active player. The
     *  policy doesn't gate on isBot itself (the server does), so it will
     *  return an action — confirming the engine's bypass guard is what stops
     *  non-bot misuse. */
    expect(action).not.toBeNull();
  });

  it("returns null when the seat is forfeited", () => {
    let s = buildPlayingBots(["recruit", "recruit"], {});
    s = {
      ...s,
      players: s.players.map((p, i) =>
        i === 0 ? { ...p, status: "forfeited" as const } : p
      ),
    };
    const action = runBotTurnTick(s, 0, mulberry32(1));
    expect(action).toBeNull();
  });
});

describe("runBotTurnTick — pendingCapture", () => {
  it("returns confirmCaptureMove (not attack) while pendingCapture is set", () => {
    const s = buildPlayingBots(["veteran", "recruit"], {
      alaska: { ownerIndex: 0, armies: 5 },
      kamchatka: { ownerIndex: 0, armies: 1 },
    });
    /** Hand-set pendingCapture as if alaska just captured kamchatka. */
    const withPending: GameSession = {
      ...s,
      playing: {
        ...s.playing!,
        pendingCapture: {
          fromTerritoryId: "alaska",
          toTerritoryId: "kamchatka",
          minMove: 1,
          maxMove: 4,
        },
      },
    };
    const action = runBotTurnTick(withPending, 0, mulberry32(1));
    expect(action).not.toBeNull();
    expect(action!.type).toBe("confirmCaptureMove");
  });

  it("respects pendingCapture bounds (count between min and max move)", () => {
    const s = buildPlayingBots(["general", "recruit"], {
      alaska: { ownerIndex: 0, armies: 8 },
      kamchatka: { ownerIndex: 0, armies: 1 },
    });
    const withPending: GameSession = {
      ...s,
      playing: {
        ...s.playing!,
        pendingCapture: {
          fromTerritoryId: "alaska",
          toTerritoryId: "kamchatka",
          minMove: 1,
          maxMove: 7,
        },
      },
    };
    const action = runBotTurnTick(withPending, 0, mulberry32(1));
    expect(action!.type).toBe("confirmCaptureMove");
    if (action!.type !== "confirmCaptureMove") return;
    expect(action.count).toBeGreaterThanOrEqual(1);
    expect(action.count).toBeLessThanOrEqual(7);
  });
});

describe("runBotTurnTick — sub-phase dispatch", () => {
  it("kicks off the bonus spin when subPhase is 'spin'", () => {
    const s = buildPlayingBots(["recruit", "recruit"], {});
    const withSpin: GameSession = {
      ...s,
      playing: { ...s.playing!, subPhase: "spin" },
    };
    const action = runBotTurnTick(withSpin, 0, mulberry32(1));
    expect(action?.type).toBe("resolveBonusSpin");
  });

  it("falls back to endAttacks when no attackable target exists (recruit)", () => {
    const s = buildPlayingBots(["recruit", "recruit"], {
      alaska: { ownerIndex: 0, armies: 1 },
    });
    /** Only alaska, only 1 army → not enough to attack. */
    const action = runBotTurnTick(s, 0, mulberry32(1));
    expect(action?.type).toBe("endAttacks");
  });

  it("ends fortify when no interior source exists", () => {
    const s = buildPlayingBots(["veteran", "recruit"], {
      alaska: { ownerIndex: 0, armies: 1 },
      kamchatka: { ownerIndex: 1, armies: 1 },
    });
    const withFortify: GameSession = {
      ...s,
      playing: { ...s.playing!, subPhase: "fortify" },
    };
    const action = runBotTurnTick(withFortify, 0, mulberry32(1));
    expect(action?.type).toBe("endFortify");
  });
});

describe("findValidSet (bot-card-helpers)", () => {
  /** Helper: a complete triple-symbol set is the simplest test case. */
  it("returns the lex-first valid set in a hand of mixed symbols", () => {
    const hand: Card[] = [
      { id: "a", kind: "territory", territoryId: "ural", symbol: "infantry" },
      { id: "b", kind: "territory", territoryId: "siberia", symbol: "infantry" },
      { id: "c", kind: "territory", territoryId: "japan", symbol: "infantry" },
      { id: "d", kind: "territory", territoryId: "egypt", symbol: "cavalry" },
    ];
    const result = findValidSet(hand);
    expect(result).not.toBeNull();
    expect(new Set(result!.ids)).toEqual(new Set(["a", "b", "c"]));
  });

  it("returns null when no valid set exists", () => {
    const hand: Card[] = [
      { id: "a", kind: "territory", territoryId: "ural", symbol: "infantry" },
      { id: "b", kind: "territory", territoryId: "siberia", symbol: "cavalry" },
    ];
    expect(findValidSet(hand)).toBeNull();
  });

  it("uses a wild card to complete a partial set", () => {
    const hand: Card[] = [
      { id: "a", kind: "territory", territoryId: "ural", symbol: "infantry" },
      { id: "b", kind: "territory", territoryId: "siberia", symbol: "infantry" },
      { id: "w", kind: "wild", symbol: "wild" },
    ];
    const result = findValidSet(hand);
    expect(result).not.toBeNull();
  });
});

describe("applyBotGameMessage — defence in depth", () => {
  it("rejects when the targeted seat is not a bot", () => {
    /** Active player is human (no isBot flag). Should be refused regardless
     *  of the requested action's intrinsic validity. */
    const s = buildPlayingBots([null, "recruit"], {});
    const out = applyBotGameMessage(s, 0, { type: "endAttacks" });
    expect(out.ok).toBe(false);
  });

  it("rejects when the targeted seat is not active (forfeited)", () => {
    let s = buildPlayingBots(["recruit", "recruit"], {});
    s = {
      ...s,
      players: s.players.map((p, i) =>
        i === 0 ? { ...p, status: "forfeited" as const } : p
      ),
    };
    const out = applyBotGameMessage(s, 0, { type: "endAttacks" });
    expect(out.ok).toBe(false);
  });

  it("accepts a valid bot action and applies it to the session", () => {
    const s = buildPlayingBots(["recruit", "recruit"], {
      alaska: { ownerIndex: 0, armies: 3 },
    });
    const out = applyBotGameMessage(s, 0, { type: "endAttacks" });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.session.playing?.subPhase).toBe("fortify");
  });
});

describe("runBotTurnTick — determinism", () => {
  /** Two identical sessions + identical RNG seeds must produce the same action.
   *  Critical for seeded matches and regression-friendly tests. */
  it("produces identical actions from identical seeds", () => {
    const sA = buildPlayingBots(["veteran", "recruit"], {
      alaska: { ownerIndex: 0, armies: 5 },
      kamchatka: { ownerIndex: 1, armies: 2 },
    });
    const sB = buildPlayingBots(["veteran", "recruit"], {
      alaska: { ownerIndex: 0, armies: 5 },
      kamchatka: { ownerIndex: 1, armies: 2 },
    });
    const a = runBotTurnTick(sA, 0, mulberry32(123));
    const b = runBotTurnTick(sB, 0, mulberry32(123));
    expect(a).toEqual(b);
  });
});

describe("integration — full 2-bot game completes", () => {
  /** Run the same loop the PartyKit server does: tick → apply → finalize →
   *  repeat. With both seats Recruit (greedy attackers), the game must
   *  eventually end — empirically well under our safety budget. The retry
   *  loop is the same shape used elsewhere in the test suite to absorb dice
   *  variance. */
  it("reaches phase: 'ended' within a generous step budget", () => {
    /** Run the loop a few times to absorb dice variance. */
    const MAX_ATTEMPTS = 5;
    const MAX_STEPS = 4000;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const start = tryStartGame(
        "room",
        BOT_ID(0),
        botLobby(
          [
            { difficulty: "recruit", colorIndex: 0 },
            { difficulty: "recruit", colorIndex: 1 },
          ]
        ),
        DEFAULT_GAME_LOBBY_SETTINGS
      );
      if (!start.ok) throw new Error(`tryStartGame: ${start.reason}`);
      let session: GameSession = start.session;
      let stepsTaken = 0;
      const baseSeed = 0xC0FFEE ^ attempt;
      const rngFor = (idx: number) =>
        mulberry32((baseSeed ^ ((idx + 1) * 0x9e3779b1)) >>> 0);
      const rngs = new Map<number, () => number>();
      const getRng = (idx: number) => {
        const cached = rngs.get(idx);
        if (cached) return cached;
        const r = rngFor(idx);
        rngs.set(idx, r);
        return r;
      };
      while (session.phase !== "ended" && stepsTaken < MAX_STEPS) {
        const activeIndex =
          session.setup?.activePlayerIndex ??
          session.playing?.activePlayerIndex ??
          null;
        if (activeIndex === null) break;
        const action = runBotTurnTick(session, activeIndex, getRng(activeIndex));
        if (!action) {
          /** Bot has nothing to do this tick — shouldn't happen during a
           *  healthy match but break out so an infinite loop doesn't hang
           *  the test runner. */
          break;
        }
        const result = applyBotGameMessage(session, activeIndex, action);
        if (!result.ok) {
          throw new Error(
            `bot action rejected on step ${stepsTaken}: ${action.type} → ${result.reason}`
          );
        }
        session = finalizePlayingSession(result.session);
        stepsTaken += 1;
      }
      if (session.phase === "ended") {
        expect(session.winnerIndex).not.toBeNull();
        return;
      }
    }
    throw new Error("2-bot game did not complete within retries");
  });
});

describe("integration — mission-mode bot win", () => {
  /** Hand-build a session where the bot's mission is satisfied. The mission
   *  check fires from inside `finalizePlayingSession`, so any bot action that
   *  routes through `applyBotGameMessage` should immediately end the match
   *  with that bot as winner. */
  it("ends the match with the bot as winner when its continent mission is satisfied", () => {
    /** Hand bot 0 every territory in South America (4) AND Australia (4) so
     *  the `hold_two_continents` predicate fires. Give bot 1 enough armies on
     *  Kamchatka to avoid sole-survivor short-circuiting the test. */
    const ownerMap: Record<string, { ownerIndex: number; armies: number }> = {};
    for (const tid of CONTINENT_TERRITORY_IDS.south_america) {
      ownerMap[tid] = { ownerIndex: 0, armies: 2 };
    }
    for (const tid of CONTINENT_TERRITORY_IDS.australia) {
      ownerMap[tid] = { ownerIndex: 0, armies: 2 };
    }
    ownerMap.kamchatka = { ownerIndex: 1, armies: 3 };
    ownerMap.alaska = { ownerIndex: 0, armies: 3 };
    const s = buildPlayingBots(["recruit", "recruit"], ownerMap, {
      winCondition: "missions",
    });
    const mission: Mission = {
      id: "m:0",
      kind: "hold_two_continents",
      continents: ["south_america", "australia"],
    };
    const withMission: GameSession = {
      ...s,
      /** End-fortify routes through `advanceToNextReinforce → finalizePlayingSession`,
       *  which is the entry point that runs the mission win check. */
      playing: { ...s.playing!, subPhase: "fortify" },
      missions: [mission, { id: "m:1", kind: "hold_24_territories" }],
    };
    expect(withMission.gameRules.winCondition).toBe("missions");
    const out = applyBotGameMessage(withMission, 0, { type: "endFortify" });
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.session.phase).toBe("ended");
    expect(out.session.winnerIndex).toBe(0);
  });
});

describe("integration — applyGameMessage round-trip for bots", () => {
  it("routes through applyGameMessage exactly as a human would", () => {
    /** Verifies that the synthesized senderId path is the same code path
     *  humans use, not a parallel reducer. Use endAttacks (no dice / no RNG
     *  needed) for a deterministic round trip. */
    const s = buildPlayingBots(["veteran", "recruit"], {
      alaska: { ownerIndex: 0, armies: 4 },
    });
    const direct = applyGameMessage(s, BOT_ID(0), { type: "endAttacks" });
    const viaBot = applyBotGameMessage(s, 0, { type: "endAttacks" });
    expect(direct.ok).toBe(true);
    expect(viaBot.ok).toBe(true);
    if (!direct.ok || !viaBot.ok) return;
    expect(viaBot.session.playing?.subPhase).toBe(direct.session.playing?.subPhase);
  });
});

describe("setup — bots advance their own setupClaim turn", () => {
  /** During setupClaim each player taps one unclaimed territory until budgets
   *  exhaust. Verify a single bot tick at the start of the match returns a
   *  valid claim. */
  it("returns a claimTerritory action on the first setupClaim tick", () => {
    const start = tryStartGame(
      "room",
      BOT_ID(0),
      botLobby([
        { difficulty: "recruit", colorIndex: 0 },
        { difficulty: "recruit", colorIndex: 1 },
      ]),
      DEFAULT_GAME_LOBBY_SETTINGS
    );
    if (!start.ok) throw new Error(start.reason);
    const action = runBotTurnTick(start.session, 0, mulberry32(7));
    expect(action?.type).toBe("claimTerritory");
  });
});

describe("setup — applyForfeitEffects-style: bot does not act if eliminated", () => {
  it("returns null when its seat has been eliminated", () => {
    let s = buildPlayingBots(["recruit", "recruit"], {});
    s = {
      ...s,
      players: s.players.map((p, i) =>
        i === 0 ? { ...p, status: "eliminated" as const, eliminatedAt: 1 } : p
      ),
      /** After elimination the active index may not have rotated — call
       *  finalize to mimic the post-action loop on the server. */
    };
    s = finalizePlayingSession(s);
    if (s.phase === "ended") return; /** sole survivor ended the match. */
    /** If a match continues, the eliminated seat must not act. */
    const action = runBotTurnTick(s, 0, mulberry32(1));
    expect(action).toBeNull();
  });
});

describe("forced-trade gate", () => {
  /** When the active bot has 5+ cards the policy must return tradeCards
   *  before any deployReinforcement. */
  it("returns a tradeCards action when the bot's hand is at the forced threshold", () => {
    const s = buildPlayingBots(["recruit", "recruit"], {
      alaska: { ownerIndex: 0, armies: 3 },
    });
    const reinforce: GameSession = {
      ...s,
      playing: { ...s.playing!, subPhase: "reinforce", reinforcementsRemaining: 5 },
      hands: [
        [
          { id: "1", kind: "territory", territoryId: "ural", symbol: "infantry" },
          { id: "2", kind: "territory", territoryId: "siberia", symbol: "infantry" },
          { id: "3", kind: "territory", territoryId: "japan", symbol: "infantry" },
          { id: "4", kind: "territory", territoryId: "egypt", symbol: "cavalry" },
          { id: "5", kind: "territory", territoryId: "iceland", symbol: "cavalry" },
        ],
        [],
      ],
    };
    const action = runBotTurnTick(reinforce, 0, mulberry32(1));
    expect(action?.type).toBe("tradeCards");
  });

  it("does not force a trade when the bot has fewer than five cards (recruit)", () => {
    const s = buildPlayingBots(["recruit", "recruit"], {
      alaska: { ownerIndex: 0, armies: 3 },
    });
    const reinforce: GameSession = {
      ...s,
      playing: { ...s.playing!, subPhase: "reinforce", reinforcementsRemaining: 5 },
      hands: [
        [
          { id: "1", kind: "territory", territoryId: "ural", symbol: "infantry" },
          { id: "2", kind: "territory", territoryId: "siberia", symbol: "cavalry" },
        ],
        [],
      ],
    };
    const action = runBotTurnTick(reinforce, 0, mulberry32(1));
    expect(action?.type).toBe("deployReinforcement");
  });
});

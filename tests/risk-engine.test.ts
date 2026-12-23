/**
 * Unit tests for the authoritative Risk engine.
 *
 * These tests deliberately reach into engine internals (`GameSession` shape)
 * to set up specific board positions and verify the post-mutation state — the
 * goal is to lock down combat math, capture handling, eliminations, turn
 * advancement, and forfeit cascades so that later phases (cards, missions,
 * bots) can refactor with confidence.
 */
import { describe, expect, it } from "vitest";
import {
  applyForfeitEffects,
  applyGameMessage,
  emptyTerritoryState,
  finalizePlayingSession,
  markPlayerDisconnected,
  markPlayerForfeitedAtPlayerIndex,
  resumeSeatByToken,
  tryAttack,
  tryConfirmCaptureMove,
  tryDeployReinforcement,
  tryEndAttacks,
  tryEndFortify,
  tryFortify,
  tryResolveBonusSpin,
  trySetupClaimPlacement,
  trySetupDeployPlacement,
  tryStartGame,
  tryTurboAttack,
  tryVoluntaryForfeit,
  type GameSession,
  type InternalPlayer,
  type LobbyRow,
} from "../party/risk-engine";
import { TERRITORY_IDS } from "../src/data/risk-board";
import { reinforceGrant } from "../src/lib/reinforce-stats";
import {
  DEFAULT_GAME_LOBBY_SETTINGS,
  lobbySettingsToGameRules,
  type GameLobbySettings,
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

function startSession(
  n: number,
  overrides: Partial<GameLobbySettings> = {}
): GameSession {
  const result = tryStartGame("room", HOST_CONN, lobbyOfSize(n), {
    ...DEFAULT_GAME_LOBBY_SETTINGS,
    ...overrides,
  });
  if (!result.ok) throw new Error(`tryStartGame failed: ${result.reason}`);
  return result.session;
}

/** Build a playing-phase session with the supplied territory ownership/army map.
 *
 * Territories not in `ownerMap` are left UNCLAIMED so the world-domination
 * check (`checkWinner`) returns null. We then anchor any player without an
 * explicit territory to one of the far-corner territories so sole-survivor
 * also returns null. Tests that want eliminations call `strandPlayer`
 * afterwards.
 */
const ANCHOR_TERRITORIES = ["madagascar", "japan", "iceland", "argentina", "great_britain", "new_guinea"];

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
  // Track which players have at least one territory in the explicit map.
  const explicitlyOwning = new Set<number>();
  for (const v of Object.values(ownerMap)) {
    if (v.ownerIndex >= 0) explicitlyOwning.add(v.ownerIndex);
  }
  // Anchor every player to at least one territory to defeat sole-survivor.
  let anchorIdx = 0;
  for (let i = 0; i < players; i++) {
    if (explicitlyOwning.has(i)) continue;
    while (anchorIdx < ANCHOR_TERRITORIES.length && seen.has(ANCHOR_TERRITORIES[anchorIdx])) {
      anchorIdx += 1;
    }
    if (anchorIdx >= ANCHOR_TERRITORIES.length) break;
    const anchor = ANCHOR_TERRITORIES[anchorIdx];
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

  const session: GameSession = {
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
  };
  return session;
}

/** Force the player at `idx` to lose all territories so they will be eliminated next finalize. */
function strandPlayer(session: GameSession, idx: number): GameSession {
  const ts: TerritoryPublicState = { ...session.territoryState };
  const reassign = session.players.findIndex(
    (p) => p.playerIndex !== idx && p.status === "active"
  );
  for (const id of TERRITORY_IDS) {
    if (ts[id].ownerIndex === idx) {
      ts[id] = { ownerIndex: reassign, armies: 1 };
    }
  }
  return { ...session, territoryState: ts };
}

describe("tryStartGame", () => {
  it("rejects fewer than two players", () => {
    const r = tryStartGame("room", HOST_CONN, lobbyOfSize(1));
    expect(r.ok).toBe(false);
  });

  it("rejects more than six players", () => {
    const r = tryStartGame("room", HOST_CONN, lobbyOfSize(7));
    expect(r.ok).toBe(false);
  });

  it("rejects when host is not the earliest connection", () => {
    const lobby = lobbyOfSize(3);
    const r = tryStartGame("room", "someone-else", lobby);
    expect(r.ok).toBe(false);
  });

  it("rejects when any player has not committed their profile", () => {
    const lobby = lobbyOfSize(3);
    lobby[1].profileApplied = false;
    const r = tryStartGame("room", HOST_CONN, lobby);
    expect(r.ok).toBe(false);
  });

  it("initialises a setupClaim session with deployRemaining = startingArmies", () => {
    const s = startSession(3, { startingArmiesPerPlayer: 12 });
    expect(s.phase).toBe("setupClaim");
    expect(s.setup?.deployRemaining).toEqual([12, 12, 12]);
    expect(s.setup?.placementsRemainingThisTurn).toBe(
      DEFAULT_GAME_LOBBY_SETTINGS.setupPlacementsPerTurn
    );
    expect(s.players.length).toBe(3);
    expect(s.players[0].playerIndex).toBe(0);
    // Resume tokens are unique.
    const tokens = s.players.map((p) => p.resumeToken);
    expect(new Set(tokens).size).toBe(tokens.length);
  });
});

describe("trySetupClaimPlacement", () => {
  it("rotates the active player after the per-turn placement budget runs out", () => {
    let s = startSession(2, { setupPlacementsPerTurn: 1, startingArmiesPerPlayer: 8 });
    const a = trySetupClaimPlacement(s, HOST_CONN, "alaska");
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    s = a.session;
    // After one placement, host's setup placements drop; turn passes to player 1.
    expect(s.setup?.activePlayerIndex).toBe(1);
    expect(s.setup?.deployRemaining[0]).toBe(7);
  });

  it("lets the same player stack on an owned territory for one army each", () => {
    let s = startSession(2, { setupPlacementsPerTurn: 3, startingArmiesPerPlayer: 8 });
    const claim = trySetupClaimPlacement(s, HOST_CONN, "alaska", 2);
    expect(claim.ok).toBe(true);
    if (!claim.ok) return;
    s = claim.session;
    expect(s.territoryState.alaska.armies).toBe(2);
    expect(s.setup?.deployRemaining[0]).toBe(6);
    // Still host's turn (2 placements left this round).
    expect(s.setup?.activePlayerIndex).toBe(0);

    const stack = trySetupClaimPlacement(s, HOST_CONN, "alaska");
    expect(stack.ok).toBe(true);
    if (!stack.ok) return;
    s = stack.session;
    expect(s.territoryState.alaska.armies).toBe(3);
    expect(s.setup?.deployRemaining[0]).toBe(5);
  });

  it("rejects claiming an opponent's territory", () => {
    let s = startSession(2, { setupPlacementsPerTurn: 1 });
    const claim1 = trySetupClaimPlacement(s, HOST_CONN, "alaska");
    expect(claim1.ok).toBe(true);
    if (!claim1.ok) return;
    s = claim1.session;
    const bad = trySetupClaimPlacement(s, CONN(1), "alaska");
    expect(bad.ok).toBe(false);
  });

  it("transitions to setupDeploy when all setup armies are spent but unclaimed regions remain", () => {
    // 2 players × 5 armies = 10 placements; 42 territories ⇒ unclaimed remain ⇒ go to setupDeploy.
    let s = startSession(2, { setupPlacementsPerTurn: 1, startingArmiesPerPlayer: 5 });
    const unclaimedOrder = TERRITORY_IDS;
    let i = 0;
    while (s.phase === "setupClaim" && i < 60) {
      const ap = s.setup!.activePlayerIndex;
      const sender = ap === 0 ? HOST_CONN : CONN(ap);
      const target = unclaimedOrder[i];
      const result = trySetupClaimPlacement(s, sender, target);
      if (!result.ok) throw new Error(result.reason);
      s = result.session;
      i += 1;
    }
    expect(s.phase).toBe("setupDeploy");
    // Setup-deploy uses reinforcement grants.
    expect(s.setup?.deployRemaining.some((v) => v > 0)).toBe(true);
  });

  it("transitions directly to playing when the last placement fills the board", () => {
    // Construct a session where every territory but one is claimed; both players
    // each have 1 placement left; the active player claims the final cell.
    let s = startSession(2, { setupPlacementsPerTurn: 1, startingArmiesPerPlayer: 1 });
    // Both have 1 placement remaining; we now have 40 unclaimed territories on
    // the board after these 2 placements would be made. To exercise the
    // direct-to-playing branch we hand-construct ts.
    const ts: TerritoryPublicState = { ...s.territoryState };
    for (let k = 0; k < TERRITORY_IDS.length; k++) {
      const id = TERRITORY_IDS[k];
      if (k === TERRITORY_IDS.length - 1) {
        ts[id] = { ownerIndex: -1, armies: 0 };
      } else {
        ts[id] = { ownerIndex: k % 2, armies: 1 };
      }
    }
    s = {
      ...s,
      territoryState: ts,
      setup: { activePlayerIndex: 0, deployRemaining: [1, 0] },
    };
    const lastId = TERRITORY_IDS[TERRITORY_IDS.length - 1];
    const r = trySetupClaimPlacement(s, HOST_CONN, lastId);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.phase).toBe("playing");
    expect(r.session.setup).toBeUndefined();
  });
});

describe("trySetupDeployPlacement", () => {
  it("adds one army at a time and rotates the turn once a player is out of reserves", () => {
    let s = startSession(2, { setupPlacementsPerTurn: 1 });
    // Skip to setupDeploy by hand: assign half the board to each player and
    // pretend everyone burned through their claim budget.
    const ts: TerritoryPublicState = { ...s.territoryState };
    for (let k = 0; k < TERRITORY_IDS.length; k++) {
      ts[TERRITORY_IDS[k]] = { ownerIndex: k % 2, armies: 1 };
    }
    s = {
      ...s,
      phase: "setupDeploy",
      territoryState: ts,
      setup: { activePlayerIndex: 0, deployRemaining: [1, 1] },
    };
    const mine = TERRITORY_IDS.find((id) => ts[id].ownerIndex === 0)!;
    const r = trySetupDeployPlacement(s, HOST_CONN, mine);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.territoryState[mine].armies).toBe(2);
    expect(r.session.setup?.deployRemaining[0]).toBe(0);
    expect(r.session.setup?.activePlayerIndex).toBe(1);
  });
});

describe("combat — tryAttack against unclaimed", () => {
  it("does not roll dice, sets pendingCapture, and counts toward spin bonus", () => {
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 5 },
      siberia: { ownerIndex: -1, armies: 0 },
    });
    const r = tryAttack(s, HOST_CONN, "ural", "siberia");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.lastCombat?.attackerRolls).toEqual([]);
    expect(r.session.playing?.pendingCapture).toMatchObject({
      fromTerritoryId: "ural",
      toTerritoryId: "siberia",
      minMove: 1,
      maxMove: 4,
    });
    expect(r.session.playing?.capturesTowardSpinBonus).toBe(1);
  });
});

describe("combat — oneCombatRoundEnemy via tryAttack", () => {
  it("respects the dice cap (attacker ≤ 3, defender ≤ 2)", () => {
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 10 },
      siberia: { ownerIndex: 1, armies: 10 },
    });
    const r = tryAttack(s, HOST_CONN, "ural", "siberia");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.lastCombat?.attackerRolls.length).toBe(3);
    expect(r.session.lastCombat?.defenderRolls.length).toBe(2);
    const atkLoss = r.session.lastCombat!.attackerLoss ?? 0;
    const defLoss = r.session.lastCombat!.defenderLoss ?? 0;
    expect(atkLoss + defLoss).toBe(2);
  });

  it("captures the territory and sets pendingCapture when defender hits zero", () => {
    // Attacker 999 vs defender 1: defender always loses. Keep player 1 alive
    // with a back-pocket territory so sole-survivor doesn't end the match.
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 100 },
      siberia: { ownerIndex: 1, armies: 1 },
      madagascar: { ownerIndex: 1, armies: 1 },
    });
    /** Dice are seeded, so each attempt needs its own cursor to get a new roll. At about 66% each, 40 misses do not happen. */
    let captured = false;
    for (let attempt = 0; attempt < 40 && !captured; attempt++) {
      const r = tryAttack({ ...s, diceCursor: s.diceCursor + attempt * 5 }, HOST_CONN, "ural", "siberia");
      if (!r.ok) continue;
      if (r.session.lastCombat?.captured) {
        captured = true;
        expect(r.session.territoryState.siberia.ownerIndex).toBe(0);
        // Provisional 1 army moved in immediately.
        expect(r.session.territoryState.siberia.armies).toBe(1);
        expect(r.session.playing?.pendingCapture).toBeDefined();
      }
    }
    expect(captured).toBe(true);
  });

  it("requires 2+ armies to attack", () => {
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 1 },
      siberia: { ownerIndex: 1, armies: 1 },
    });
    const r = tryAttack(s, HOST_CONN, "ural", "siberia");
    expect(r.ok).toBe(false);
  });

  it("rejects non-adjacent attacks", () => {
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 5 },
      argentina: { ownerIndex: 1, armies: 1 },
    });
    const r = tryAttack(s, HOST_CONN, "ural", "argentina");
    expect(r.ok).toBe(false);
  });

  it("rejects attacking own territory", () => {
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 5 },
      siberia: { ownerIndex: 0, armies: 1 },
    });
    const r = tryAttack(s, HOST_CONN, "ural", "siberia");
    expect(r.ok).toBe(false);
  });

  it("rejects when out of turn", () => {
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 5 },
      siberia: { ownerIndex: 1, armies: 1 },
    });
    const r = tryAttack(s, CONN(1), "ural", "siberia");
    expect(r.ok).toBe(false);
  });
});

describe("tryConfirmCaptureMove", () => {
  it("rejects values outside [minMove, maxMove]", () => {
    const base = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 5 },
      siberia: { ownerIndex: -1, armies: 0 },
    });
    const attacked = tryAttack(base, HOST_CONN, "ural", "siberia");
    if (!attacked.ok) throw new Error("attack should claim unclaimed");
    const s = attacked.session;
    const tooMany = tryConfirmCaptureMove(s, HOST_CONN, "ural", "siberia", 100);
    expect(tooMany.ok).toBe(false);
    const tooFew = tryConfirmCaptureMove(s, HOST_CONN, "ural", "siberia", 0);
    expect(tooFew.ok).toBe(false);
  });

  it("applies the delta over the provisional 1-army move and clears pendingCapture", () => {
    const base = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 5 },
      siberia: { ownerIndex: -1, armies: 0 },
    });
    const attacked = tryAttack(base, HOST_CONN, "ural", "siberia");
    expect(attacked.ok).toBe(true);
    if (!attacked.ok) return;
    // After the provisional move the attacker has 4 on ural and 1 on siberia.
    expect(attacked.session.territoryState.ural.armies).toBe(4);
    expect(attacked.session.territoryState.siberia.armies).toBe(1);
    // Confirm moving 3 total.
    const confirmed = tryConfirmCaptureMove(attacked.session, HOST_CONN, "ural", "siberia", 3);
    expect(confirmed.ok).toBe(true);
    if (!confirmed.ok) return;
    expect(confirmed.session.territoryState.ural.armies).toBe(2);
    expect(confirmed.session.territoryState.siberia.armies).toBe(3);
    expect(confirmed.session.playing?.pendingCapture).toBeUndefined();
  });
});

describe("tryTurboAttack", () => {
  it("delegates to single-roll attack for unclaimed targets", () => {
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 5 },
      siberia: { ownerIndex: -1, armies: 0 },
    });
    const r = tryTurboAttack(s, HOST_CONN, "ural", "siberia");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.playing?.pendingCapture?.toTerritoryId).toBe("siberia");
  });

  it("rolls multiple times until attacker drops below 2 or captures", () => {
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 12 },
      siberia: { ownerIndex: 1, armies: 1 },
      madagascar: { ownerIndex: 1, armies: 1 },
    });
    const r = tryTurboAttack(s, HOST_CONN, "ural", "siberia");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // Either captured (pending move) or attacker fell to 1.
    const captured = r.session.playing?.pendingCapture !== undefined;
    const exhausted = r.session.territoryState.ural.armies < 2;
    expect(captured || exhausted).toBe(true);
  });
});

describe("tryDeployReinforcement", () => {
  it("deploys up to the remaining count and transitions reinforce→attack at zero", () => {
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 1 },
    });
    s.playing!.subPhase = "reinforce";
    s.playing!.reinforcementsRemaining = 3;
    const r = tryDeployReinforcement(s, HOST_CONN, "ural", 3);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.territoryState.ural.armies).toBe(4);
    expect(r.session.playing?.reinforcementsRemaining).toBe(0);
    expect(r.session.playing?.subPhase).toBe("attack");
  });

  it("rejects deploying more than reinforcementsRemaining", () => {
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 1 },
    });
    s.playing!.subPhase = "reinforce";
    s.playing!.reinforcementsRemaining = 2;
    const r = tryDeployReinforcement(s, HOST_CONN, "ural", 3);
    expect(r.ok).toBe(false);
  });

  it("rejects deploying onto an opponent's territory", () => {
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 1 },
      siberia: { ownerIndex: 1, armies: 1 },
    });
    s.playing!.subPhase = "reinforce";
    s.playing!.reinforcementsRemaining = 2;
    const r = tryDeployReinforcement(s, HOST_CONN, "siberia", 1);
    expect(r.ok).toBe(false);
  });
});

describe("tryFortify + tryEndFortify + tryEndAttacks", () => {
  it("requires fortify to use a connected own-territory path", () => {
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 5 },
      siberia: { ownerIndex: 0, armies: 1 },
      // Add a non-connected own territory.
      argentina: { ownerIndex: 0, armies: 5 },
    });
    s.playing!.subPhase = "fortify";
    const goodPath = tryFortify(s, HOST_CONN, "ural", "siberia", 2);
    expect(goodPath.ok).toBe(true);
    const badPath = tryFortify(s, HOST_CONN, "ural", "argentina", 2);
    expect(badPath.ok).toBe(false);
  });

  it("end-attacks → fortify; end-fortify → next eligible player's reinforce", () => {
    let s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 3 },
      siberia: { ownerIndex: 1, armies: 1 },
    });
    expect(s.playing?.subPhase).toBe("attack");
    const end1 = tryEndAttacks(s, HOST_CONN);
    expect(end1.ok).toBe(true);
    if (!end1.ok) return;
    s = end1.session;
    expect(s.playing?.subPhase).toBe("fortify");
    const end2 = tryEndFortify(s, HOST_CONN);
    expect(end2.ok).toBe(true);
    if (!end2.ok) return;
    s = end2.session;
    expect(s.playing?.activePlayerIndex).toBe(1);
    expect(s.playing?.subPhase).toBe("reinforce");
  });
});

describe("eliminations, sole-survivor, world-domination via finalizePlayingSession", () => {
  it("marks an opponent eliminated when they lose their last territory", () => {
    const s = strandPlayer(
      buildPlaying(3, {
        ural: { ownerIndex: 0, armies: 1 },
        siberia: { ownerIndex: 2, armies: 1 },
      }),
      1
    );
    const fin = finalizePlayingSession(s);
    const victim = fin.players.find((p) => p.playerIndex === 1)!;
    expect(victim.status).toBe("eliminated");
    expect(victim.eliminatedAt).toBeGreaterThan(0);
    // Still in playing because 2 active players remain.
    expect(fin.phase).toBe("playing");
  });

  it("ends as winner when only one active player has territories", () => {
    let s = buildPlaying(3, {});
    // Fill every territory with player 0.
    const ts: TerritoryPublicState = { ...s.territoryState };
    for (const id of TERRITORY_IDS) {
      ts[id] = { ownerIndex: 0, armies: 1 };
    }
    s = { ...s, territoryState: ts };
    const fin = finalizePlayingSession(s);
    expect(fin.phase).toBe("ended");
    expect(fin.winnerIndex).toBe(0);
  });

  it("ends with no winner when every active player vanishes (impossible normally, defensive)", () => {
    const s = buildPlaying(2, {});
    // Force-mark both forfeited.
    const s2: GameSession = {
      ...s,
      players: s.players.map((p) => ({ ...p, status: "forfeited" as const })),
    };
    const fin = finalizePlayingSession(s2);
    expect(fin.phase).toBe("ended");
  });
});

describe("nextEligiblePlayerIndex behaviour via turn advancement", () => {
  it("skips forfeited seats in the rotation", () => {
    let s = buildPlaying(3, {
      ural: { ownerIndex: 0, armies: 2 },
      siberia: { ownerIndex: 2, armies: 2 },
      argentina: { ownerIndex: 1, armies: 2 },
    });
    // End host's attacks and fortify; next should skip forfeited seats.
    s = {
      ...s,
      players: s.players.map((p) =>
        p.playerIndex === 1 ? { ...p, status: "forfeited" as const, connectionId: "" } : p
      ),
    };
    const ea = tryEndAttacks(s, HOST_CONN);
    if (!ea.ok) throw new Error(ea.reason);
    const ef = tryEndFortify(ea.session, HOST_CONN);
    if (!ef.ok) throw new Error(ef.reason);
    expect(ef.session.playing?.activePlayerIndex).toBe(2);
  });
});

describe("forfeit cascades — applyForfeitEffects", () => {
  it("voluntarily forfeiting the active player advances the turn", () => {
    const s = buildPlaying(3, {
      ural: { ownerIndex: 0, armies: 3 },
      siberia: { ownerIndex: 1, armies: 1 },
      argentina: { ownerIndex: 2, armies: 1 },
    });
    const r = tryVoluntaryForfeit(s, HOST_CONN);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const next = r.session;
    expect(next.players[0].status).toBe("forfeited");
    expect(next.playing?.activePlayerIndex).not.toBe(0);
  });

  it("during setup, sole survivor wins immediately after the rest forfeit", () => {
    let s = startSession(2);
    // Forfeit one player while in setupClaim.
    s = {
      ...s,
      players: s.players.map((p) =>
        p.playerIndex === 1 ? { ...p, status: "forfeited" as const, connectionId: "" } : p
      ),
    };
    const finished = applyForfeitEffects(s, 1);
    expect(finished.phase).toBe("ended");
    expect(finished.winnerIndex).toBe(0);
  });

  it.each([0, 1, 2])("setup reaches play when seat %i forfeits partway through", (victim) => {
    let s = startSession(3, { startingArmiesPerPlayer: 4 });
    let placements = 0;
    while (s.phase !== "playing") {
      if (placements === 4) {
        const f = tryVoluntaryForfeit(s, s.players[victim].connectionId);
        if (!f.ok) throw new Error(f.reason);
        s = f.session;
      }
      const active = s.setup!.activePlayerIndex;
      expect(s.players[active].status).toBe("active");
      const conn = s.players[active].connectionId;
      const own = TERRITORY_IDS.find((id) => s.territoryState[id].ownerIndex === active);
      const free = TERRITORY_IDS.find((id) => s.territoryState[id].ownerIndex === -1);
      const r = s.phase === "setupClaim" ? trySetupClaimPlacement(s, conn, free!) : trySetupDeployPlacement(s, conn, own!);
      if (!r.ok) throw new Error(r.reason);
      s = r.session;
      expect(++placements).toBeLessThan(60);
    }
    expect(s.playing?.activePlayerIndex).not.toBe(victim);
  });

  it.each(["setupClaim", "setupDeploy"] as const)("starts the next phase when the last seat still placing in %s forfeits", (phase) => {
    const base = startSession(3);
    const territoryState = { ...base.territoryState };
    TERRITORY_IDS.slice(0, 9).forEach((id, i) => {
      territoryState[id] = { ownerIndex: i % 3, armies: 1 };
    });
    const s: GameSession = {
      ...base,
      phase,
      territoryState,
      setup: { activePlayerIndex: 1, deployRemaining: [0, 2, 0], placementsRemainingThisTurn: 1 },
    };
    const r = tryVoluntaryForfeit(s, CONN(1));
    if (!r.ok) throw new Error(r.reason);
    if (phase === "setupClaim") {
      expect(r.session.phase).toBe("setupDeploy");
      expect(r.session.setup?.deployRemaining[1]).toBe(0);
      expect(r.session.setup?.activePlayerIndex).toBe(0);
    } else {
      expect(r.session.phase).toBe("playing");
      expect(r.session.playing?.activePlayerIndex).not.toBe(1);
    }
  });
});

describe("reconnect grace + resumeSeatByToken", () => {
  it("marks an active seat disconnected with a reconnect deadline", () => {
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 1 },
      siberia: { ownerIndex: 1, armies: 1 },
    });
    const next = markPlayerDisconnected(s, HOST_CONN, 99_999);
    expect(next?.players[0].status).toBe("disconnected");
    expect(next?.players[0].reconnectDeadlineMs).toBe(99_999);
    expect(next?.players[0].connectionId).toBe("");
  });

  it("resumes a disconnected seat by token and reassigns host if seat 0", () => {
    const base = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 1 },
      siberia: { ownerIndex: 1, armies: 1 },
    });
    const downed = markPlayerDisconnected(base, HOST_CONN, 99_999)!;
    const r = resumeSeatByToken(downed, "new-conn", base.players[0].resumeToken);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.players[0].connectionId).toBe("new-conn");
    expect(r.session.players[0].status).toBe("active");
    expect(r.session.hostConnectionId).toBe("new-conn");
  });

  it("rejects an invalid token", () => {
    const base = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 1 },
      siberia: { ownerIndex: 1, armies: 1 },
    });
    const downed = markPlayerDisconnected(base, HOST_CONN, 99_999)!;
    const r = resumeSeatByToken(downed, "new-conn", "wrong");
    expect(r.ok).toBe(false);
  });

  it("expiring grace via markPlayerForfeitedAtPlayerIndex flips to forfeited", () => {
    const base = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 1 },
      siberia: { ownerIndex: 1, armies: 1 },
    });
    const downed = markPlayerDisconnected(base, HOST_CONN, 99_999)!;
    const expired = markPlayerForfeitedAtPlayerIndex(downed, 0);
    expect(expired.players[0].status).toBe("forfeited");
    expect(expired.players[0].resumeToken).toBe("");
  });
});

describe("spin bonus — captures threshold", () => {
  it("grants spin credit only after the required captures and clears on resolve", () => {
    let s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 6 },
      siberia: { ownerIndex: -1, armies: 0 },
      irkutsk: { ownerIndex: -1, armies: 0 },
    }, { bonusSpinsEnabled: true, territoriesPerSpinBonus: 2 });

    // First unclaimed claim → 1 capture toward threshold.
    const a1 = tryAttack(s, HOST_CONN, "ural", "siberia");
    if (!a1.ok) throw new Error(a1.reason);
    s = a1.session;
    expect(s.playing?.capturesTowardSpinBonus).toBe(1);
    expect(s.spinCreditNextTurn?.[0]).toBeFalsy();
    // Confirm move to clear pendingCapture before next attack.
    const c1 = tryConfirmCaptureMove(s, HOST_CONN, "ural", "siberia", 1);
    if (!c1.ok) throw new Error(c1.reason);
    s = c1.session;
    // Need to attack from a contiguous territory; siberia is now ours and adjacent to irkutsk.
    s.territoryState.siberia.armies = 5;
    const a2 = tryAttack(s, HOST_CONN, "siberia", "irkutsk");
    if (!a2.ok) throw new Error(a2.reason);
    s = a2.session;
    expect(s.playing?.capturesTowardSpinBonus).toBe(2);
    expect(s.spinCreditNextTurn?.[0]).toBe(true);
  });

  it("rolls a 1–5 bonus and pushes it into reinforcementsRemaining when resolved", () => {
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 1 },
    });
    s.playing!.subPhase = "spin";
    s.playing!.reinforcementsRemaining = reinforceGrant(s.territoryState, 0);
    s.spinCreditNextTurn![0] = true;
    const r = tryResolveBonusSpin(s, HOST_CONN);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.session.playing?.subPhase).toBe("reinforce");
    const bonus = r.session.playing?.lastSpinBonus ?? 0;
    expect(bonus).toBeGreaterThanOrEqual(1);
    expect(bonus).toBeLessThanOrEqual(5);
    expect(r.session.playing?.reinforcementsRemaining).toBe(
      reinforceGrant(s.territoryState, 0) + bonus
    );
  });

  it("does not award spin credit when bonus wheel is disabled", () => {
    let s = buildPlaying(
      2,
      {
        ural: { ownerIndex: 0, armies: 6 },
        siberia: { ownerIndex: -1, armies: 0 },
      },
      { bonusSpinsEnabled: false, territoriesPerSpinBonus: 1 }
    );
    const r = tryAttack(s, HOST_CONN, "ural", "siberia");
    if (!r.ok) throw new Error(r.reason);
    s = r.session;
    expect(s.spinCreditNextTurn?.[0]).toBeFalsy();
  });
});

describe("applyGameMessage dispatch", () => {
  it("rejects unknown actions and lobby-only messages while in-match", () => {
    const s = buildPlaying(2, {});
    const r = applyGameMessage(s, HOST_CONN, { type: "startGame" });
    expect(r.ok).toBe(false);
  });
});

describe("matchStats — combat accumulation", () => {
  it("tryStartGame initialises zero-filled per-seat counters", () => {
    const s = startSession(3);
    expect(s.matchStats.capturesByPlayer).toEqual([0, 0, 0]);
    expect(s.matchStats.battlesByPlayer).toEqual([0, 0, 0]);
    expect(s.matchStats.attackerLossesByPlayer).toEqual([0, 0, 0]);
    expect(s.matchStats.defenderLossesByPlayer).toEqual([0, 0, 0]);
    expect(s.matchStats.cardsTradedByPlayer).toEqual([0, 0, 0]);
    expect(s.matchStats.biggestBattle).toBeUndefined();
  });

  it("tryAttack against an enemy bumps battles + losses on both sides", () => {
    /** Big stacks both sides → one round always pairs 2 dice and loses exactly 2 armies total. */
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 10 },
      siberia: { ownerIndex: 1, armies: 10 },
    });
    const r = tryAttack(s, HOST_CONN, "ural", "siberia");
    if (!r.ok) throw new Error(r.reason);
    const lc = r.session.lastCombat!;
    const atk = lc.attackerLoss ?? 0;
    const def = lc.defenderLoss ?? 0;
    expect(r.session.matchStats.battlesByPlayer).toEqual([1, 1]);
    expect(r.session.matchStats.attackerLossesByPlayer[0]).toBe(atk);
    expect(r.session.matchStats.defenderLossesByPlayer[1]).toBe(def);
    expect(r.session.matchStats.capturesByPlayer).toEqual([0, 0]);
    /** biggestBattle is set whenever any dice were lost. */
    if (atk + def > 0) {
      expect(r.session.matchStats.biggestBattle?.attackerIndex).toBe(0);
      expect(r.session.matchStats.biggestBattle?.defenderIndex).toBe(1);
      expect(r.session.matchStats.biggestBattle?.combinedLosses).toBe(atk + def);
    }
  });

  it("tryAttack on a successful capture bumps captures on the attacker", () => {
    /** Mass attacker vs single defender; iterate over flake risk. */
    let captured = false;
    for (let attempt = 0; attempt < 40 && !captured; attempt++) {
      const s = buildPlaying(2, {
        ural: { ownerIndex: 0, armies: 80 },
        siberia: { ownerIndex: 1, armies: 1 },
        madagascar: { ownerIndex: 1, armies: 1 },
      });
      const r = tryAttack(s, HOST_CONN, "ural", "siberia");
      if (!r.ok) continue;
      if (r.session.lastCombat?.captured) {
        captured = true;
        expect(r.session.matchStats.capturesByPlayer[0]).toBe(1);
        expect(r.session.matchStats.capturesByPlayer[1]).toBe(0);
      }
    }
    expect(captured).toBe(true);
  });

  it("tryTurboAttack accumulates battles across multiple rounds", () => {
    /** Force ≥2 rounds with 10 vs 10. */
    const s = buildPlaying(2, {
      ural: { ownerIndex: 0, armies: 25 },
      siberia: { ownerIndex: 1, armies: 25 },
    });
    const r = tryTurboAttack(s, HOST_CONN, "ural", "siberia");
    if (!r.ok) throw new Error(r.reason);
    /** Each round bumps both seats' battles by 1; expect ≥ 2 rounds before turbo stops. */
    expect(r.session.matchStats.battlesByPlayer[0]).toBeGreaterThanOrEqual(2);
    expect(r.session.matchStats.battlesByPlayer[0]).toBe(r.session.matchStats.battlesByPlayer[1]);
  });
});

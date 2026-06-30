/**
 * Pure Risk rules + state transitions. PartyKit `index.ts` owns revision + I/O.
 */
import { TERRITORY_BY_ID, TERRITORY_IDS } from "../src/data/risk-board";
import {
  countOwnedTerritories,
  reinforceGrant,
  reinforceSnapshotDetail,
} from "../src/lib/reinforce-stats";
import {
  DEFAULT_GAME_LOBBY_SETTINGS,
  lobbySettingsToGameRules,
  type ClientToServerMessage,
  type GamePhase,
  type GameLobbySettings,
  type GameRules,
  type LastCombat,
  type PendingCapture,
  type PlayerStatus,
  type PlayingSubPhase,
  type RoomSnapshot,
  type StandingRow,
  type TerritoryPublicState,
} from "../src/types/game-room";

const LOG = "[risk]";

export type LobbyRow = {
  connectionId: string;
  connectedAt: number;
  displayName: string;
  /** Committed tactical color 0–5 after profileApplied. */
  colorIndex: number;
  profileApplied: boolean;
};

export type InternalPlayer = {
  connectionId: string;
  playerIndex: number;
  colorIndex: number;
  displayName: string;
  connectedAt: number;
  status: PlayerStatus;
  eliminatedAt?: number;
  /** Secret to reclaim seat after disconnect; cleared on forfeit. */
  resumeToken: string;
  reconnectDeadlineMs?: number;
};

export type GameSession = {
  roomId: string;
  phase: GamePhase;
  hostConnectionId: string;
  players: InternalPlayer[];
  /** Increments when a seat is marked eliminated (for standings tie-break). */
  eliminationSeq: number;
  /** Match rules from lobby; always set once a game has started. */
  gameRules: GameRules;
  territoryState: TerritoryPublicState;
  setup?: {
    activePlayerIndex: number;
    deployRemaining: number[];
    /** setupClaim only: actions remaining before passing to the next player. */
    placementsRemainingThisTurn?: number;
  };
  playing?: {
    activePlayerIndex: number;
    subPhase: PlayingSubPhase;
    reinforcementsRemaining: number;
    hasFortified: boolean;
    pendingCapture?: PendingCapture;
    lastSpinBonus?: number;
    /** Active player's captures this playing turn toward spin bonus (resets on turn advance). */
    capturesTowardSpinBonus: number;
  };
  /** Playing phase only: player earned a bonus wheel at the start of their next turn. */
  spinCreditNextTurn?: boolean[];
  lastCombat: LastCombat | null;
  winnerIndex: number | null;
};

/** Valid player counts at startGame; the actual per-player army budget lives in `gameRules.startingArmiesPerPlayer`. */
export const SUPPORTED_PLAYER_COUNTS: ReadonlySet<number> = new Set([2, 3, 4, 5, 6]);

export function emptyTerritoryState(): TerritoryPublicState {
  const s: TerritoryPublicState = {};
  for (const id of TERRITORY_IDS) {
    s[id] = { ownerIndex: -1, armies: 0 };
  }
  return s;
}

function warn(reason: string) {
  console.warn(LOG, reason);
}

function rollDice(count: number): number[] {
  const buf = new Uint32Array(count);
  crypto.getRandomValues(buf);
  const rolls = Array.from(buf, (v) => (v % 6) + 1);
  return rolls.sort((a, b) => b - a);
}

/** 75%:1, 15%:2, 7%:3, 2%:4, 1%:5; uniform 0–99. */
function rollBonusSpinTroops(): number {
  const u = new Uint32Array(1);
  crypto.getRandomValues(u);
  const r = Number(u[0]! % 100);
  if (r < 75) return 1;
  if (r < 90) return 2;
  if (r < 97) return 3;
  if (r < 99) return 4;
  return 5;
}

function ensureSpinCreditArray(session: GameSession): boolean[] {
  const n = session.players.length;
  const cur = session.spinCreditNextTurn;
  if (cur && cur.length === n) return [...cur];
  return Array(n).fill(false);
}

function setSpinCreditForPlayer(session: GameSession, playerIndex: number): GameSession {
  const arr = ensureSpinCreditArray(session);
  arr[playerIndex] = true;
  return { ...session, spinCreditNextTurn: arr };
}

function incrementCapturesTowardSpinBonus(session: GameSession, actorIndex: number): GameSession {
  if (session.phase !== "playing" || !session.playing) return session;
  if (session.playing.activePlayerIndex !== actorIndex) return session;
  const cur = session.playing.capturesTowardSpinBonus ?? 0;
  return {
    ...session,
    playing: {
      ...session.playing,
      capturesTowardSpinBonus: cur + 1,
    },
  };
}

/** One new territory gained: count toward spin bonus threshold and mark spin credit for next turn when threshold met. */
function recordTerritoryCaptureForSpinBonus(session: GameSession, playerIndex: number): GameSession {
  if (!session.gameRules.bonusSpinsEnabled) {
    return session;
  }
  let s = incrementCapturesTowardSpinBonus(session, playerIndex);
  if (s.phase !== "playing" || !s.playing) return s;
  const required = s.gameRules.spinBonusCapturesRequired;
  const cur = s.playing.capturesTowardSpinBonus ?? 0;
  if (cur >= required) {
    s = setSpinCreditForPlayer(s, playerIndex);
  }
  return s;
}

/** Start of a player's turn: reinforce, or spin first if they earned credit last turn. */
function beginTurnAtReinforceOrSpin(session: GameSession, next: number): GameSession {
  const grant = reinforceGrant(session.territoryState, next);
  const credits = ensureSpinCreditArray(session);
  const wantsSpin = credits[next];
  const bonusOn = session.gameRules.bonusSpinsEnabled;
  return {
    ...session,
    spinCreditNextTurn: credits,
    playing: {
      activePlayerIndex: next,
      subPhase: wantsSpin && bonusOn ? "spin" : "reinforce",
      reinforcementsRemaining: grant,
      hasFortified: false,
      pendingCapture: undefined,
      lastSpinBonus: undefined,
      capturesTowardSpinBonus: 0,
    },
    lastCombat: null,
  };
}

function countOwned(state: TerritoryPublicState, playerIndex: number): number {
  return countOwnedTerritories(state, playerIndex);
}

/** Still competing (not forfeited / eliminated); may be temporarily disconnected. */
export function playerIsCompeting(p: InternalPlayer): boolean {
  return p.status === "active" || p.status === "disconnected";
}

function isEligibleForTurn(
  players: InternalPlayer[],
  territoryState: TerritoryPublicState,
  idx: number
): boolean {
  return playerIsCompeting(players[idx]) && countOwned(territoryState, idx) > 0;
}

/** Next seat after `from` (wrapping) that may take a turn; `null` if none. */
function nextEligiblePlayerIndex(
  players: InternalPlayer[],
  territoryState: TerritoryPublicState,
  from: number
): number | null {
  const n = players.length;
  for (let step = 1; step <= n; step++) {
    const idx = (from + step) % n;
    if (isEligibleForTurn(players, territoryState, idx)) return idx;
  }
  return null;
}

/** First seat in join order eligible for a turn (used when entering playing). */
function firstEligiblePlayerIndex(players: InternalPlayer[], territoryState: TerritoryPublicState): number {
  const n = players.length;
  for (let i = 0; i < n; i++) {
    if (isEligibleForTurn(players, territoryState, i)) return i;
  }
  return 0;
}

/** World domination: every territory must be owned by the same player (42/42). */
function checkWinner(ts: TerritoryPublicState, playerCount: number): number | null {
  let winner: number | null = null;
  for (const id of TERRITORY_IDS) {
    const o = ts[id].ownerIndex;
    if (o < 0) return null;
    if (winner === null) winner = o;
    else if (o !== winner) return null;
  }
  if (winner !== null && winner >= 0 && winner < playerCount) return winner;
  return null;
}

function applyWorldDominationIfWinner(session: GameSession): GameSession {
  if (session.phase !== "playing") return session;
  const w = checkWinner(session.territoryState, session.players.length);
  if (w === null) return { ...session, winnerIndex: null };
  return {
    ...session,
    phase: "ended",
    winnerIndex: w,
    playing: undefined,
    setup: undefined,
    spinCreditNextTurn: undefined,
    /** Keep final combat on the snapshot so clients can finish dice / VFX before the win screen. */
    lastCombat: session.lastCombat,
  };
}

function applyEliminations(session: GameSession): GameSession {
  if (session.phase !== "playing") return session;
  let seq = session.eliminationSeq;
  let changed = false;
  const players = session.players.map((p) => {
    if (p.status === "forfeited" || p.status === "eliminated") return p;
    if (!playerIsCompeting(p)) return p;
    if (countOwned(session.territoryState, p.playerIndex) > 0) return p;
    changed = true;
    seq += 1;
    return { ...p, status: "eliminated" as const, eliminatedAt: seq };
  });
  if (!changed) return session;
  return { ...session, players, eliminationSeq: seq };
}

function ensureActivePlayerEligible(session: GameSession): GameSession {
  if (session.phase !== "playing" || !session.playing) return session;
  const { activePlayerIndex } = session.playing;
  if (isEligibleForTurn(session.players, session.territoryState, activePlayerIndex)) {
    return session;
  }
  const next = nextEligiblePlayerIndex(session.players, session.territoryState, activePlayerIndex);
  if (next === null) return session;
  return beginTurnAtReinforceOrSpin(session, next);
}

function applySoleSurvivorEnd(session: GameSession): GameSession {
  if (session.phase !== "playing") return session;
  const survivors: number[] = [];
  for (let i = 0; i < session.players.length; i++) {
    if (
      playerIsCompeting(session.players[i]) &&
      countOwned(session.territoryState, i) > 0
    ) {
      survivors.push(i);
    }
  }
  if (survivors.length === 1) {
    const w = survivors[0]!;
    return {
      ...session,
      phase: "ended",
      winnerIndex: w,
      playing: undefined,
      setup: undefined,
      spinCreditNextTurn: undefined,
      lastCombat: session.lastCombat,
    };
  }
  if (survivors.length === 0) {
    return {
      ...session,
      phase: "ended",
      winnerIndex: null,
      playing: undefined,
      setup: undefined,
      spinCreditNextTurn: undefined,
      lastCombat: session.lastCombat,
    };
  }
  return session;
}

/** During setup: if only one (or zero) active players remain, end the match. */
function applySetupSoleSurvivorEnd(session: GameSession): GameSession {
  if (session.phase !== "setupClaim" && session.phase !== "setupDeploy") return session;
  const activeIndices: number[] = [];
  for (let i = 0; i < session.players.length; i++) {
    if (playerIsCompeting(session.players[i])) activeIndices.push(i);
  }
  if (activeIndices.length === 1) {
    const w = activeIndices[0]!;
    return {
      ...session,
      phase: "ended",
      winnerIndex: w,
      setup: undefined,
      playing: undefined,
      lastCombat: session.lastCombat,
    };
  }
  if (activeIndices.length === 0) {
    return {
      ...session,
      phase: "ended",
      winnerIndex: null,
      setup: undefined,
      playing: undefined,
      lastCombat: session.lastCombat,
    };
  }
  return session;
}

/** After a forfeit, ensure setup turn points at an active player with placements remaining. */
function ensureSetupActivePlayerEligible(session: GameSession): GameSession {
  if (!session.setup) return session;
  if (session.phase !== "setupClaim" && session.phase !== "setupDeploy") return session;
  const { deployRemaining } = session.setup;
  const n = session.players.length;

  function canTakeTurn(idx: number): boolean {
    return playerIsCompeting(session.players[idx]) && deployRemaining[idx] > 0;
  }

  const ap = session.setup.activePlayerIndex;
  if (canTakeTurn(ap)) return session;

  const perTurn = session.gameRules.setupPlacementsPerTurn;
  for (let step = 1; step <= n; step++) {
    const idx = (ap + step) % n;
    if (canTakeTurn(idx)) {
      return {
        ...session,
        setup: {
          ...session.setup,
          activePlayerIndex: idx,
          placementsRemainingThisTurn: perTurn,
        },
      };
    }
  }

  for (let i = 0; i < n; i++) {
    if (playerIsCompeting(session.players[i]) && deployRemaining[i] > 0) {
      return {
        ...session,
        setup: {
          ...session.setup,
          activePlayerIndex: i,
          placementsRemainingThisTurn: perTurn,
        },
      };
    }
  }
  return session;
}

/**
 * Shared follow-up when a seat becomes forfeited (voluntary or disconnect):
 * advance playing turn if needed, end during setup if one survivor, fix setup active index.
 */
export function applyForfeitEffects(session: GameSession, victimPlayerIndex: number): GameSession {
  let s = session;
  if (s.playing && s.playing.activePlayerIndex === victimPlayerIndex) {
    s = advanceToNextReinforce(s);
  }
  s = applySetupSoleSurvivorEnd(s);
  if ((s.phase === "setupClaim" || s.phase === "setupDeploy") && s.setup) {
    s = ensureSetupActivePlayerEligible(s);
  }
  return s;
}

/** After any territory / turn change while playing: eliminations, turn fix, win checks. */
export function finalizePlayingSession(session: GameSession): GameSession {
  if (session.phase !== "playing") {
    return applyWorldDominationIfWinner(session);
  }
  let s = applyEliminations(session);
  s = ensureActivePlayerEligible(s);
  if (s.phase === "ended") return s;
  s = applySoleSurvivorEnd(s);
  if (s.phase === "ended") return s;
  return applyWorldDominationIfWinner(s);
}

function ownerOf(ts: TerritoryPublicState, tid: string): number {
  return ts[tid].ownerIndex;
}

function canReach(
  ts: TerritoryPublicState,
  playerIndex: number,
  from: string,
  to: string
): boolean {
  if (from === to) return true;
  const visited = new Set<string>([from]);
  const q = [from];
  while (q.length) {
    const cur = q.pop()!;
    if (cur === to) return true;
    for (const nb of TERRITORY_BY_ID[cur].adjacency) {
      if (visited.has(nb)) continue;
      if (ownerOf(ts, nb) !== playerIndex) continue;
      visited.add(nb);
      q.push(nb);
    }
  }
  return false;
}

export function tryStartGame(
  roomId: string,
  hostConnectionId: string,
  lobby: LobbyRow[],
  lobbySettings: GameLobbySettings = DEFAULT_GAME_LOBBY_SETTINGS
): { ok: true; session: GameSession } | { ok: false; reason: string } {
  const n = lobby.length;
  if (n < 2 || n > 6) {
    warn(`startGame: bad player count ${n}`);
    return { ok: false, reason: "Need 2–6 players." };
  }
  if (!SUPPORTED_PLAYER_COUNTS.has(n)) {
    return { ok: false, reason: "Invalid player count." };
  }
  const sorted = [...lobby].sort((a, b) => a.connectedAt - b.connectedAt);
  if (sorted[0].connectionId !== hostConnectionId) {
    return { ok: false, reason: "Only the host can start." };
  }
  if (!sorted.every((p) => p.profileApplied)) {
    return { ok: false, reason: "All players must confirm callsign and color." };
  }
  const players: InternalPlayer[] = sorted.map((p, i) => ({
    connectionId: p.connectionId,
    playerIndex: i,
    colorIndex: ((p.colorIndex % 6) + 6) % 6,
    displayName: p.displayName || "Recruit",
    connectedAt: p.connectedAt,
    status: "active",
    resumeToken: crypto.randomUUID(),
  }));

  const gameRules = lobbySettingsToGameRules(lobbySettings);
  const total = gameRules.startingArmiesPerPlayer;

  const session: GameSession = {
    roomId,
    phase: "setupClaim",
    hostConnectionId,
    players,
    gameRules,
    territoryState: emptyTerritoryState(),
    setup: {
      activePlayerIndex: 0,
      deployRemaining: Array.from({ length: n }, () => total),
      placementsRemainingThisTurn: gameRules.setupPlacementsPerTurn,
    },
    lastCombat: null,
    winnerIndex: null,
    eliminationSeq: 0,
  };
  return { ok: true, session };
}

function activeConnection(session: GameSession, senderId: string): InternalPlayer | undefined {
  return session.players.find((p) => p.connectionId === senderId && p.status === "active");
}

/** Next seat with deploy budget after `fromIndex` (wraps; may return same player if only they have armies left). */
function findNextWithArmies(rem: number[], fromIndex: number): number {
  const n = rem.length;
  for (let s = 1; s <= n; s++) {
    const idx = (fromIndex + s) % n;
    if (rem[idx] > 0) return idx;
  }
  return fromIndex;
}

function transitionToPlaying(session: GameSession, ts: TerritoryPublicState): GameSession {
  const first = firstEligiblePlayerIndex(session.players, ts);
  const n = session.players.length;
  const withCredits: GameSession = {
    ...session,
    phase: "playing",
    territoryState: ts,
    setup: undefined,
    spinCreditNextTurn: Array(n).fill(false),
    lastCombat: null,
    winnerIndex: null,
    eliminationSeq: session.eliminationSeq ?? 0,
  };
  return beginTurnAtReinforceOrSpin(withCredits, first);
}

/**
 * setupClaim: each player starts with `gameRules.startingArmiesPerPlayer` placements.
 * - unclaimed territory → claim with `count` armies (default 1), spends `count` from budget
 * - own territory → +1 army (spends 1); `count` is ignored
 * Turn passes to the next player who still has placements (wraps).
 * When all budgets are spent and empty regions remain → setupDeploy (reinforcement grants).
 */
export function trySetupClaimPlacement(
  session: GameSession,
  senderId: string,
  territoryId: string,
  armyCount?: number
): { ok: true; session: GameSession } | { ok: false; reason: string } {
  if (session.phase !== "setupClaim" || !session.setup) {
    return { ok: false, reason: "Invalid phase." };
  }
  const actor = activeConnection(session, senderId);
  if (!actor) return { ok: false, reason: "Not a player." };
  const ap = session.setup.activePlayerIndex;
  if (actor.playerIndex !== ap) {
    return { ok: false, reason: "Not your turn." };
  }
  const { deployRemaining } = session.setup;
  if (deployRemaining[actor.playerIndex] <= 0) {
    return { ok: false, reason: "No setup armies left." };
  }
  if (!TERRITORY_BY_ID[territoryId]) return { ok: false, reason: "Unknown territory." };

  const cell = session.territoryState[territoryId];
  const owner = cell.ownerIndex;

  let ts: TerritoryPublicState;
  let spend: number;
  if (owner === -1) {
    const budget = deployRemaining[actor.playerIndex];
    const want =
      armyCount !== undefined ? Math.floor(armyCount) : 1;
    if (!Number.isFinite(want) || want < 1) {
      return { ok: false, reason: "Invalid army count." };
    }
    if (want > budget) {
      return { ok: false, reason: "Not enough setup armies for that claim." };
    }
    spend = want;
    ts = {
      ...session.territoryState,
      [territoryId]: { ownerIndex: actor.playerIndex, armies: want },
    };
  } else if (owner === actor.playerIndex) {
    spend = 1;
    ts = {
      ...session.territoryState,
      [territoryId]: { ...cell, armies: cell.armies + 1 },
    };
  } else {
    return { ok: false, reason: "Choose unclaimed territory or one you own." };
  }

  const rem = [...deployRemaining];
  rem[actor.playerIndex] -= spend;

  const allDone = rem.every((r) => r === 0);
  if (allDone) {
    const unclaimedLeft = TERRITORY_IDS.some((id) => ts[id].ownerIndex === -1);
    if (!unclaimedLeft) {
      return { ok: true, session: finalizePlayingSession(transitionToPlaying(session, ts)) };
    }
    const grants = session.players.map((_, i) => reinforceGrant(ts, i));
    const activeDeploy = findNextWithArmies(grants, -1);
    const nextSession: GameSession = {
      ...session,
      phase: "setupDeploy",
      territoryState: ts,
      setup: {
        activePlayerIndex: activeDeploy,
        deployRemaining: grants,
      },
      lastCombat: null,
    };
    return { ok: true, session: finalizePlayingSession(nextSession) };
  }

  const rules = session.gameRules;
  const prevPlacements =
    session.setup.placementsRemainingThisTurn ?? rules.setupPlacementsPerTurn;
  const placementsLeft = prevPlacements - 1;

  const actorIdx = actor.playerIndex;
  const stillHas = rem[actorIdx] > 0;
  let nextActive: number;
  let nextPlacements: number;

  if (!stillHas) {
    nextActive = findNextWithArmies(rem, actorIdx);
    nextPlacements = rules.setupPlacementsPerTurn;
  } else if (placementsLeft <= 0) {
    nextActive = findNextWithArmies(rem, actorIdx);
    nextPlacements = rules.setupPlacementsPerTurn;
  } else {
    nextActive = actorIdx;
    nextPlacements = placementsLeft;
  }

  const nextSession: GameSession = {
    ...session,
    territoryState: ts,
    setup: {
      activePlayerIndex: nextActive,
      deployRemaining: rem,
      placementsRemainingThisTurn: nextPlacements,
    },
    lastCombat: null,
  };
  return { ok: true, session: finalizePlayingSession(nextSession) };
}

/** Place territory-based + continent reinforcement reserves on owned regions (one army per tap). */
export function trySetupDeployPlacement(
  session: GameSession,
  senderId: string,
  territoryId: string
): { ok: true; session: GameSession } | { ok: false; reason: string } {
  if (session.phase !== "setupDeploy" || !session.setup) {
    return { ok: false, reason: "Invalid phase." };
  }
  const actor = activeConnection(session, senderId);
  if (!actor) return { ok: false, reason: "Not a player." };
  const ap = session.setup.activePlayerIndex;
  if (actor.playerIndex !== ap) {
    return { ok: false, reason: "Not your turn." };
  }
  const { deployRemaining } = session.setup;
  if (deployRemaining[actor.playerIndex] <= 0) {
    return { ok: false, reason: "No reserves left." };
  }
  if (!TERRITORY_BY_ID[territoryId]) return { ok: false, reason: "Unknown territory." };

  const cell = session.territoryState[territoryId];
  const owner = cell.ownerIndex;
  if (owner !== actor.playerIndex) {
    return { ok: false, reason: "Choose one of your territories." };
  }

  const ts: TerritoryPublicState = {
    ...session.territoryState,
    [territoryId]: { ...cell, armies: cell.armies + 1 },
  };

  const rem = [...deployRemaining];
  rem[actor.playerIndex] -= 1;

  const allDone = rem.every((r) => r === 0);
  if (allDone) {
    return { ok: true, session: finalizePlayingSession(transitionToPlaying(session, ts)) };
  }

  const activeNext =
    rem[actor.playerIndex] > 0
      ? actor.playerIndex
      : findNextWithArmies(rem, actor.playerIndex);
  const nextSession: GameSession = {
    ...session,
    territoryState: ts,
    setup: { activePlayerIndex: activeNext, deployRemaining: rem },
    lastCombat: null,
  };
  return { ok: true, session: finalizePlayingSession(nextSession) };
}

export function tryClaimTerritory(
  session: GameSession,
  senderId: string,
  territoryId: string,
  armyCount?: number
): { ok: true; session: GameSession } | { ok: false; reason: string } {
  return trySetupClaimPlacement(session, senderId, territoryId, armyCount);
}

export function tryPlaceSetupArmy(
  session: GameSession,
  senderId: string,
  territoryId: string
): { ok: true; session: GameSession } | { ok: false; reason: string } {
  return trySetupDeployPlacement(session, senderId, territoryId);
}

export function tryResolveBonusSpin(
  session: GameSession,
  senderId: string
): { ok: true; session: GameSession } | { ok: false; reason: string } {
  if (session.phase !== "playing" || !session.playing) return { ok: false, reason: "Invalid phase." };
  if (session.playing.subPhase !== "spin") return { ok: false, reason: "Not in bonus spin phase." };
  const actor = activeConnection(session, senderId);
  if (!actor || actor.playerIndex !== session.playing.activePlayerIndex) {
    return { ok: false, reason: "Not your turn." };
  }
  const idx = session.playing.activePlayerIndex;
  const credits = ensureSpinCreditArray(session);
  credits[idx] = false;
  const bonus = rollBonusSpinTroops();
  const nextSession: GameSession = {
    ...session,
    spinCreditNextTurn: credits,
    playing: {
      ...session.playing,
      subPhase: "reinforce",
      reinforcementsRemaining: session.playing.reinforcementsRemaining + bonus,
      lastSpinBonus: bonus,
    },
  };
  return { ok: true, session: finalizePlayingSession(nextSession) };
}

export function tryDeployReinforcement(
  session: GameSession,
  senderId: string,
  territoryId: string,
  count: number
): { ok: true; session: GameSession } | { ok: false; reason: string } {
  if (session.phase !== "playing" || !session.playing) return { ok: false, reason: "Invalid phase." };
  if (session.playing.subPhase === "spin") return { ok: false, reason: "Resolve bonus spin first." };
  if (session.playing.subPhase !== "reinforce") return { ok: false, reason: "Not in reinforce phase." };
  const actor = activeConnection(session, senderId);
  if (!actor || actor.playerIndex !== session.playing.activePlayerIndex) {
    return { ok: false, reason: "Not your turn." };
  }
  if (count < 1) return { ok: false, reason: "Invalid count." };
  if (count > session.playing.reinforcementsRemaining) return { ok: false, reason: "Too many armies." };
  if (!TERRITORY_BY_ID[territoryId]) return { ok: false, reason: "Unknown territory." };
  if (ownerOf(session.territoryState, territoryId) !== actor.playerIndex) {
    return { ok: false, reason: "Not your territory." };
  }

  const ts = {
    ...session.territoryState,
    [territoryId]: {
      ...session.territoryState[territoryId],
      armies: session.territoryState[territoryId].armies + count,
    },
  };
  const left = session.playing.reinforcementsRemaining - count;
  const playing = { ...session.playing, reinforcementsRemaining: left, lastSpinBonus: undefined };
  if (left === 0) {
    playing.subPhase = "attack";
    playing.pendingCapture = undefined;
  }
  const nextSession: GameSession = {
    ...session,
    territoryState: ts,
    playing,
    lastCombat: null,
  };
  return { ok: true, session: finalizePlayingSession(nextSession) };
}

/** One dice battle vs an enemy-owned territory; on capture, applies provisional min armies and sets pendingCapture. */
function oneCombatRoundEnemy(
  ts: TerritoryPublicState,
  fromTerritoryId: string,
  toTerritoryId: string,
  actorPlayerIndex: number
): {
  territoryState: TerritoryPublicState;
  lastCombat: LastCombat;
  pendingCapture: PendingCapture | undefined;
} {
  const atkArmies = ts[fromTerritoryId].armies;
  const defArmies = ts[toTerritoryId].armies;
  const defenderPlayerIndex = ownerOf(ts, toTerritoryId);
  const attackerDiceCount = Math.min(3, atkArmies - 1);
  const defenderDiceCount = Math.min(2, defArmies);
  const attackerRolls = rollDice(attackerDiceCount);
  const defenderRolls = rollDice(defenderDiceCount);

  let atkLoss = 0;
  let defLoss = 0;
  const pairs = Math.min(attackerRolls.length, defenderRolls.length);
  for (let i = 0; i < pairs; i++) {
    if (attackerRolls[i] > defenderRolls[i]) defLoss += 1;
    else atkLoss += 1;
  }

  let newFrom = atkArmies - atkLoss;
  const newTo = defArmies - defLoss;
  let newTs: TerritoryPublicState = {
    ...ts,
    [fromTerritoryId]: { ...ts[fromTerritoryId], armies: newFrom },
    [toTerritoryId]: { ...ts[toTerritoryId], armies: newTo },
  };

  let lastCombat: LastCombat = {
    attackerRolls,
    defenderRolls,
    result: `Attacker ${atkLoss} lost, defender ${defLoss} lost.`,
    fromTerritoryId,
    toTerritoryId,
    attackerPlayerIndex: actorPlayerIndex,
    defenderPlayerIndex,
    captured: false,
    attackerLoss: atkLoss,
    defenderLoss: defLoss,
  };

  if (newTo <= 0) {
    /** Player may advance 1…(armies on attacker after combat − 1); must leave ≥1 on the source. */
    const maxMove = Math.max(newFrom - 1, 1);
    const minMove = 1;
    const moveIn = Math.min(minMove, maxMove);
    newFrom -= moveIn;
    newTs = {
      ...newTs,
      [fromTerritoryId]: { ownerIndex: actorPlayerIndex, armies: newFrom },
      [toTerritoryId]: { ownerIndex: actorPlayerIndex, armies: moveIn },
    };
    lastCombat = {
      ...lastCombat,
      captured: true,
      result: `Captured: choose armies to advance (${minMove}–${maxMove}).`,
    };
    return {
      territoryState: newTs,
      lastCombat,
      pendingCapture: {
        fromTerritoryId,
        toTerritoryId,
        minMove,
        maxMove,
      },
    };
  }

  return { territoryState: newTs, lastCombat, pendingCapture: undefined };
}

export function tryConfirmCaptureMove(
  session: GameSession,
  senderId: string,
  fromTerritoryId: string,
  toTerritoryId: string,
  count: number
): { ok: true; session: GameSession } | { ok: false; reason: string } {
  if (session.phase !== "playing" || !session.playing) return { ok: false, reason: "Invalid phase." };
  if (session.playing.subPhase === "spin") return { ok: false, reason: "Resolve bonus spin first." };
  if (session.playing.subPhase !== "attack") return { ok: false, reason: "Not in attack phase." };
  const pending = session.playing.pendingCapture;
  if (!pending) return { ok: false, reason: "No pending capture." };
  if (pending.fromTerritoryId !== fromTerritoryId || pending.toTerritoryId !== toTerritoryId) {
    return { ok: false, reason: "Territory mismatch." };
  }
  const c = Math.floor(count);
  if (c < pending.minMove || c > pending.maxMove || !Number.isFinite(count)) {
    return { ok: false, reason: "Invalid army count." };
  }
  const actor = activeConnection(session, senderId);
  if (!actor || actor.playerIndex !== session.playing.activePlayerIndex) {
    return { ok: false, reason: "Not your turn." };
  }
  const ts = session.territoryState;
  if (ownerOf(ts, fromTerritoryId) !== actor.playerIndex || ownerOf(ts, toTerritoryId) !== actor.playerIndex) {
    return { ok: false, reason: "Invalid territories." };
  }

  const currentFrom = ts[fromTerritoryId].armies;
  const currentTo = ts[toTerritoryId].armies;
  const delta = c - pending.minMove;
  const newFromArmies = currentFrom - delta;
  const newToArmies = currentTo + delta;
  if (newFromArmies < 1 || newToArmies < 1) {
    return { ok: false, reason: "Must leave at least 1 army on each territory." };
  }

  const newTs: TerritoryPublicState = {
    ...ts,
    [fromTerritoryId]: { ...ts[fromTerritoryId], armies: newFromArmies },
    [toTerritoryId]: { ...ts[toTerritoryId], armies: newToArmies },
  };

  return {
    ok: true,
    session: finalizePlayingSession({
      ...session,
      territoryState: newTs,
      playing: { ...session.playing, pendingCapture: undefined },
      lastCombat: null,
    }),
  };
}

export function tryAttack(
  session: GameSession,
  senderId: string,
  fromTerritoryId: string,
  toTerritoryId: string
): { ok: true; session: GameSession } | { ok: false; reason: string } {
  if (session.phase !== "playing" || !session.playing) return { ok: false, reason: "Invalid phase." };
  if (session.playing.subPhase === "spin") return { ok: false, reason: "Resolve bonus spin first." };
  if (session.playing.subPhase !== "attack") return { ok: false, reason: "Not in attack phase." };
  if (session.playing.pendingCapture) {
    return { ok: false, reason: "Confirm troop move first." };
  }
  const actor = activeConnection(session, senderId);
  if (!actor || actor.playerIndex !== session.playing.activePlayerIndex) {
    return { ok: false, reason: "Not your turn." };
  }
  const fromT = TERRITORY_BY_ID[fromTerritoryId];
  const toT = TERRITORY_BY_ID[toTerritoryId];
  if (!fromT || !toT) return { ok: false, reason: "Unknown territory." };
  if (!fromT.adjacency.includes(toTerritoryId)) return { ok: false, reason: "Not adjacent." };
  const ts = session.territoryState;
  if (ownerOf(ts, fromTerritoryId) !== actor.playerIndex) return { ok: false, reason: "Not your territory." };
  const defIdx = ownerOf(ts, toTerritoryId);
  if (defIdx === actor.playerIndex) return { ok: false, reason: "Cannot attack own territory." };
  const atkArmies = ts[fromTerritoryId].armies;
  if (atkArmies < 2) return { ok: false, reason: "Need 2+ armies to attack or claim." };

  if (defIdx < 0) {
    const maxMove = atkArmies - 1;
    const newTs: TerritoryPublicState = {
      ...ts,
      [fromTerritoryId]: { ...ts[fromTerritoryId], armies: atkArmies - 1 },
      [toTerritoryId]: { ownerIndex: actor.playerIndex, armies: 1 },
    };
    const lastCombat: LastCombat = {
      attackerRolls: [],
      defenderRolls: [],
      result: `Unclaimed territory: choose armies to move in (1–${maxMove}). Confirm in the command panel.`,
      fromTerritoryId,
      toTerritoryId,
    };
    let claimed: GameSession = {
      ...session,
      territoryState: newTs,
      lastCombat,
      playing: {
        ...session.playing,
        pendingCapture: {
          fromTerritoryId,
          toTerritoryId,
          minMove: 1,
          maxMove,
        },
      },
    };
    claimed = recordTerritoryCaptureForSpinBonus(claimed, actor.playerIndex);
    return {
      ok: true,
      session: finalizePlayingSession(claimed),
    };
  }

  const defArmies = ts[toTerritoryId].armies;
  if (defArmies < 1) return { ok: false, reason: "Invalid defender armies." };

  const round = oneCombatRoundEnemy(ts, fromTerritoryId, toTerritoryId, actor.playerIndex);
  let nextSession: GameSession = {
    ...session,
    territoryState: round.territoryState,
    lastCombat: round.lastCombat,
    playing: round.pendingCapture
      ? { ...session.playing, pendingCapture: round.pendingCapture }
      : session.playing,
  };
  if (round.lastCombat.captured) {
    nextSession = recordTerritoryCaptureForSpinBonus(nextSession, actor.playerIndex);
  }
  return { ok: true, session: finalizePlayingSession(nextSession) };
}

export function tryTurboAttack(
  session: GameSession,
  senderId: string,
  fromTerritoryId: string,
  toTerritoryId: string
): { ok: true; session: GameSession } | { ok: false; reason: string } {
  if (session.phase !== "playing" || !session.playing) return { ok: false, reason: "Invalid phase." };
  if (session.playing.subPhase === "spin") return { ok: false, reason: "Resolve bonus spin first." };
  if (session.playing.subPhase !== "attack") return { ok: false, reason: "Not in attack phase." };
  if (session.playing.pendingCapture) {
    return { ok: false, reason: "Confirm troop move first." };
  }
  const actor = activeConnection(session, senderId);
  if (!actor || actor.playerIndex !== session.playing.activePlayerIndex) {
    return { ok: false, reason: "Not your turn." };
  }
  const fromT = TERRITORY_BY_ID[fromTerritoryId];
  const toT = TERRITORY_BY_ID[toTerritoryId];
  if (!fromT || !toT) return { ok: false, reason: "Unknown territory." };
  if (!fromT.adjacency.includes(toTerritoryId)) return { ok: false, reason: "Not adjacent." };

  let current = session;
  const ts0 = current.territoryState;
  if (ownerOf(ts0, toTerritoryId) < 0) {
    return tryAttack(session, senderId, fromTerritoryId, toTerritoryId);
  }

  for (;;) {
    const ts = current.territoryState;
    const atkArmies = ts[fromTerritoryId].armies;
    if (atkArmies < 2) {
      return { ok: true, session: finalizePlayingSession(current) };
    }
    const defIdx = ownerOf(ts, toTerritoryId);
    if (defIdx < 0) {
      return tryAttack(current, senderId, fromTerritoryId, toTerritoryId);
    }
    if (defIdx === actor.playerIndex) {
      return { ok: false, reason: "Cannot attack own territory." };
    }

    const defArmies = ts[toTerritoryId].armies;
    if (defArmies < 1) return { ok: false, reason: "Invalid defender armies." };

    const round = oneCombatRoundEnemy(ts, fromTerritoryId, toTerritoryId, actor.playerIndex);
    current = {
      ...current,
      territoryState: round.territoryState,
      lastCombat: { ...round.lastCombat, fromTurbo: true },
      playing: round.pendingCapture
        ? { ...current.playing!, pendingCapture: round.pendingCapture }
        : current.playing,
    };
    if (round.pendingCapture) {
      const withCredit = recordTerritoryCaptureForSpinBonus(current, actor.playerIndex);
      return { ok: true, session: finalizePlayingSession(withCredit) };
    }
    const newAtk = round.territoryState[fromTerritoryId].armies;
    if (newAtk < 2) {
      return { ok: true, session: finalizePlayingSession(current) };
    }
  }
}

export function tryEndAttacks(
  session: GameSession,
  senderId: string
): { ok: true; session: GameSession } | { ok: false; reason: string } {
  if (session.phase !== "playing" || !session.playing) return { ok: false, reason: "Invalid phase." };
  if (session.playing.subPhase === "spin") return { ok: false, reason: "Resolve bonus spin first." };
  if (session.playing.subPhase !== "attack") return { ok: false, reason: "Not in attack phase." };
  if (session.playing.pendingCapture) {
    return { ok: false, reason: "Confirm troop move first." };
  }
  const actor = activeConnection(session, senderId);
  if (!actor || actor.playerIndex !== session.playing.activePlayerIndex) {
    return { ok: false, reason: "Not your turn." };
  }
  return {
    ok: true,
    session: {
      ...session,
      playing: {
        ...session.playing,
        subPhase: "fortify",
        hasFortified: false,
        pendingCapture: undefined,
      },
      lastCombat: null,
    },
  };
}

export function tryFortify(
  session: GameSession,
  senderId: string,
  fromTerritoryId: string,
  toTerritoryId: string,
  count: number
): { ok: true; session: GameSession } | { ok: false; reason: string } {
  if (session.phase !== "playing" || !session.playing) return { ok: false, reason: "Invalid phase." };
  if (session.playing.subPhase === "spin") return { ok: false, reason: "Resolve bonus spin first." };
  if (session.playing.subPhase !== "fortify") return { ok: false, reason: "Not in fortify phase." };
  const actor = activeConnection(session, senderId);
  if (!actor || actor.playerIndex !== session.playing.activePlayerIndex) {
    return { ok: false, reason: "Not your turn." };
  }
  if (count < 1) return { ok: false, reason: "Invalid count." };
  const ts = session.territoryState;
  if (ownerOf(ts, fromTerritoryId) !== actor.playerIndex) return { ok: false, reason: "Not your territory." };
  if (ownerOf(ts, toTerritoryId) !== actor.playerIndex) return { ok: false, reason: "Not your territory." };
  if (!canReach(ts, actor.playerIndex, fromTerritoryId, toTerritoryId)) {
    return { ok: false, reason: "No connected path." };
  }
  const fromArmies = ts[fromTerritoryId].armies;
  if (fromArmies <= count) return { ok: false, reason: "Not enough armies." };

  const newTs = {
    ...ts,
    [fromTerritoryId]: { ...ts[fromTerritoryId], armies: fromArmies - count },
    [toTerritoryId]: { ...ts[toTerritoryId], armies: ts[toTerritoryId].armies + count },
  };

  return {
    ok: true,
    session: {
      ...session,
      territoryState: newTs,
      playing: { ...session.playing! },
      lastCombat: null,
    },
  };
}

export function advanceToNextReinforce(session: GameSession): GameSession {
  if (!session.playing) return session;
  const cur = session.playing.activePlayerIndex;
  const next = nextEligiblePlayerIndex(session.players, session.territoryState, cur);
  if (next === null) {
    return finalizePlayingSession(session);
  }
  return finalizePlayingSession(beginTurnAtReinforceOrSpin(session, next));
}

export function tryEndFortify(
  session: GameSession,
  senderId: string
): { ok: true; session: GameSession } | { ok: false; reason: string } {
  if (session.phase !== "playing" || !session.playing) return { ok: false, reason: "Invalid phase." };
  if (session.playing.subPhase === "spin") return { ok: false, reason: "Resolve bonus spin first." };
  if (session.playing.subPhase !== "fortify") return { ok: false, reason: "Not in fortify phase." };
  const actor = activeConnection(session, senderId);
  if (!actor || actor.playerIndex !== session.playing.activePlayerIndex) {
    return { ok: false, reason: "Not your turn." };
  }

  return { ok: true, session: advanceToNextReinforce(session) };
}

export function markPlayerForfeited(session: GameSession, connectionId: string): GameSession {
  return {
    ...session,
    players: session.players.map((p) =>
      p.connectionId === connectionId
        ? {
            ...p,
            status: "forfeited" as const,
            connectionId: "",
            reconnectDeadlineMs: undefined,
            resumeToken: "",
          }
        : p
    ),
  };
}

/** When connection id is already cleared (disconnect grace expiry). */
export function markPlayerForfeitedAtPlayerIndex(session: GameSession, playerIndex: number): GameSession {
  return {
    ...session,
    players: session.players.map((p) =>
      p.playerIndex === playerIndex && p.status === "disconnected"
        ? {
            ...p,
            status: "forfeited" as const,
            connectionId: "",
            reconnectDeadlineMs: undefined,
            resumeToken: "",
          }
        : p
    ),
  };
}

export function markPlayerDisconnected(
  session: GameSession,
  connectionId: string,
  deadlineMs: number
): GameSession | null {
  const victim = session.players.find((p) => p.connectionId === connectionId && p.status === "active");
  if (!victim) return null;
  return {
    ...session,
    players: session.players.map((p) =>
      p.connectionId === connectionId
        ? {
            ...p,
            status: "disconnected" as const,
            connectionId: "",
            reconnectDeadlineMs: deadlineMs,
          }
        : p
    ),
  };
}

export function resumeSeatByToken(
  session: GameSession,
  newConnectionId: string,
  token: string
): { ok: true; session: GameSession } | { ok: false; reason: string } {
  const trimmed = typeof token === "string" ? token.trim() : "";
  if (!trimmed) return { ok: false, reason: "Missing resume token." };
  const idx = session.players.findIndex(
    (p) => p.status === "disconnected" && p.resumeToken === trimmed
  );
  if (idx < 0) return { ok: false, reason: "Invalid or expired session." };

  let next: GameSession = {
    ...session,
    players: session.players.map((p) =>
      p.playerIndex === idx
        ? {
            ...p,
            status: "active" as const,
            connectionId: newConnectionId,
            reconnectDeadlineMs: undefined,
          }
        : p
    ),
  };
  if (idx === 0) {
    next = { ...next, hostConnectionId: newConnectionId };
  }
  return { ok: true, session: next };
}

/** Voluntary quit while still connected: keeps connectionId so the client can spectate as the same seat. */
export function markPlayerVoluntaryForfeit(session: GameSession, connectionId: string): GameSession {
  return {
    ...session,
    players: session.players.map((p) =>
      p.connectionId === connectionId && p.status === "active"
        ? { ...p, status: "forfeited" as const }
        : p
    ),
  };
}

export function tryVoluntaryForfeit(
  session: GameSession,
  senderId: string
): { ok: true; session: GameSession } | { ok: false; reason: string } {
  if (session.phase === "lobby" || session.phase === "ended") {
    return { ok: false, reason: "No match in progress." };
  }
  const victim = session.players.find((p) => p.connectionId === senderId && p.status === "active");
  if (!victim) {
    return { ok: false, reason: "Cannot forfeit now." };
  }
  const s = markPlayerVoluntaryForfeit(session, senderId);
  return { ok: true, session: applyForfeitEffects(s, victim.playerIndex) };
}

function buildStandings(session: GameSession): StandingRow[] {
  if (session.phase !== "ended") return [];
  const n = session.players.length;
  const winner = session.winnerIndex;
  const rows: StandingRow[] = [];
  if (winner !== null && winner >= 0 && winner < n) {
    const wp = session.players[winner]!;
    rows.push({
      rank: 1,
      playerIndex: winner,
      displayName: wp.displayName?.length ? wp.displayName : "Recruit",
    });
  }
  const others = session.players
    .map((p, i) => ({ i, p }))
    .filter(({ i }) => i !== winner)
    .sort((a, b) => {
      const ea = a.p.eliminatedAt ?? -1;
      const eb = b.p.eliminatedAt ?? -1;
      if (ea !== eb) return eb - ea;
      return a.i - b.i;
    });
  let rank = winner !== null && winner >= 0 && winner < n ? 2 : 1;
  for (const { i, p } of others) {
    rows.push({
      rank,
      playerIndex: i,
      displayName: p.displayName?.length ? p.displayName : "Recruit",
    });
    rank += 1;
  }
  return rows;
}

export function sessionToSnapshot(session: GameSession, revision: number): RoomSnapshot {
  const spinTarget = session.gameRules.spinBonusCapturesRequired;
  const playingSnap = session.playing
    ? {
        ...session.playing,
        spinBonusCaptureTarget: spinTarget,
        ...(session.playing.subPhase === "reinforce" || session.playing.subPhase === "spin"
          ? {
              reinforceDetail: reinforceSnapshotDetail(
                session.territoryState,
                session.playing.activePlayerIndex
              ),
            }
          : {}),
      }
    : undefined;

  const setupSnap = session.setup
    ? {
        ...session.setup,
        ...(session.phase === "setupDeploy"
          ? {
              reinforceDetail: reinforceSnapshotDetail(
                session.territoryState,
                session.setup.activePlayerIndex
              ),
            }
          : {}),
      }
    : undefined;

  return {
    roomId: session.roomId,
    revision,
    phase: session.phase,
    hostConnectionId: session.hostConnectionId,
    players: session.players.map((p) => ({
      connectionId: p.connectionId,
      playerIndex: p.playerIndex,
      colorIndex: p.colorIndex,
      displayName: p.displayName,
      connectedAt: p.connectedAt,
      status: p.status,
      profileApplied: true,
      ...(p.eliminatedAt !== undefined ? { eliminatedAt: p.eliminatedAt } : {}),
      ...(p.status === "disconnected" && p.reconnectDeadlineMs !== undefined
        ? { reconnectDeadlineMs: p.reconnectDeadlineMs }
        : {}),
    })),
    territoryState: session.territoryState,
    setup: setupSnap,
    playing: playingSnap,
    lastCombat: session.lastCombat,
    winnerIndex: session.winnerIndex,
    ...(session.phase === "ended" ? { standings: buildStandings(session) } : {}),
    gameRules: session.gameRules,
  };
}

export function applyGameMessage(
  session: GameSession,
  senderId: string,
  msg: ClientToServerMessage
): { ok: true; session: GameSession } | { ok: false; reason: string } {
  switch (msg.type) {
    case "claimTerritory":
      return trySetupClaimPlacement(session, senderId, msg.territoryId, msg.count);
    case "placeSetupArmy":
      return trySetupDeployPlacement(session, senderId, msg.territoryId);
    case "deployReinforcement":
      return tryDeployReinforcement(session, senderId, msg.territoryId, msg.count);
    case "attack":
      return tryAttack(session, senderId, msg.fromTerritoryId, msg.toTerritoryId);
    case "turboAttack":
      return tryTurboAttack(session, senderId, msg.fromTerritoryId, msg.toTerritoryId);
    case "confirmCaptureMove":
      return tryConfirmCaptureMove(
        session,
        senderId,
        msg.fromTerritoryId,
        msg.toTerritoryId,
        msg.count
      );
    case "endAttacks":
      return tryEndAttacks(session, senderId);
    case "fortify":
      return tryFortify(session, senderId, msg.fromTerritoryId, msg.toTerritoryId, msg.count);
    case "endFortify":
      return tryEndFortify(session, senderId);
    case "resolveBonusSpin":
      return tryResolveBonusSpin(session, senderId);
    case "forfeit":
      return tryVoluntaryForfeit(session, senderId);
    case "resumeSeat":
      return { ok: false, reason: "Resume is handled on the server." };
    case "setName":
    case "setLobbyProfile":
    case "setLobbyGameSettings":
    case "startGame":
    case "returnToLobby":
      return { ok: false, reason: "Lobby-only message." };
    default:
      return { ok: false, reason: "Unknown game action." };
  }
}

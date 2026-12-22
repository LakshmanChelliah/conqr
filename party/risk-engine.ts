/**
 * Pure Risk rules + state transitions (no sockets, no timers).
 *
 * PartyKit `index.ts` owns revision counters, I/O, and broadcasting; this
 * module owns the GameSession state machine: lobby → setupClaim/setupDeploy →
 * playing (reinforce / attack / fortify) → ended.
 *
 * Invariants:
 *   - Every mutator checks the sender is the active competing seat.
 *   - Combat dice and other stochastic outcomes use the caller-supplied RNG
 *     (or session match seed) — never Math.random.
 *   - Public snapshots omit private hands/missions; those go through dossiers.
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
  type BotDifficulty,
  type Card,
  type ClientToServerMessage,
  type GamePhase,
  type GameLobbySettings,
  type GameRules,
  type LastCombat,
  type MatchStats,
  type Mission,
  type PendingCapture,
  type PlayerStatus,
  type PlayingSubPhase,
  type RoomSnapshot,
  type SeatDossier,
  type StandingRow,
  type TerritoryPublicState,
} from "../src/types/game-room";
import {
  FORCED_TRADE_HAND_SIZE,
  buildDeck,
  mustForceTrade,
  setBonus,
  shuffleInPlace,
  validateSet,
} from "./cards";
import { dealMissions, missionAchieved } from "./missions";
import { mulberry32, resolveMatchSeed } from "./rng";

const LOG = "[risk]";

export type LobbyRow = {
  connectionId: string;
  connectedAt: number;
  displayName: string;
  /** Committed tactical color 0–5 after profileApplied. */
  colorIndex: number;
  profileApplied: boolean;
  /**
   * Bot seats have a synthetic connectionId (`bot:<uuid>`) and skip the
   * profileApplied gate; humans always start with `isBot: false`.
   */
  isBot?: boolean;
  botDifficulty?: BotDifficulty;
};

export type InternalPlayer = {
  connectionId: string;
  playerIndex: number;
  colorIndex: number;
  displayName: string;
  connectedAt: number;
  status: PlayerStatus;
  eliminatedAt?: number;
  /** Secret to reclaim seat after disconnect; cleared on forfeit. Empty for bots. */
  resumeToken: string;
  reconnectDeadlineMs?: number;
  /** True for AI-controlled seats; never set on resume / setLobbyProfile. */
  isBot?: boolean;
  botDifficulty?: BotDifficulty;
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
    /**
     * Cards-only: set to true the first time the active player captures any
     * enemy or unclaimed territory this turn. Drives the end-of-attack draw.
     */
    earnedCardThisTurn: boolean;
  };
  /** Playing phase only: player earned a bonus wheel at the start of their next turn. */
  spinCreditNextTurn?: boolean[];
  /** Risk cards: shuffled remaining deck (top of deck = end of array via pop). */
  deck?: Card[];
  /** Risk cards: discard pile reshuffled into `deck` when it empties. */
  discard?: Card[];
  /** Per-seat hand. Index aligns with `players`. Only populated when `gameRules.cardsEnabled`. */
  hands?: Card[][];
  /** Number of completed trades so far this match. Drives `setBonus` progression. */
  setsTradedCount?: number;
  /** Per-seat mission. Only populated when `gameRules.winCondition === "missions"`. */
  missions?: Mission[];
  /**
   * Integer seed used as the basis for every randomised match feature: card
   * shuffle, mission dealing, dice rolls, bonus spins, and per-bot RNGs. When
   * the host supplied a seed string in lobby settings it is hashed via
   * `hashSeedString`; otherwise this is a fresh `nonceSeed()`.
   */
  matchSeed: number;
  /**
   * Threaded mulberry32 cursor used exclusively by dice rolls and bonus
   * spins. Cards/missions/bots each derive an independent stream from
   * `matchSeed`. Initialised to `matchSeed` at game start and bumped on
   * every dice draw so two consecutive battles in the same turn don't
   * share rolls.
   */
  diceCursor: number;
  /** Running per-match counters (captures, battles, losses, trades, biggest battle). */
  matchStats: MatchStats;
  lastCombat: LastCombat | null;
  winnerIndex: number | null;
};

/** Fresh zero-filled stats for a brand-new match with `playerCount` seats. */
function emptyMatchStats(playerCount: number): MatchStats {
  const zeros = () => Array.from({ length: playerCount }, () => 0);
  return {
    capturesByPlayer: zeros(),
    battlesByPlayer: zeros(),
    attackerLossesByPlayer: zeros(),
    defenderLossesByPlayer: zeros(),
    cardsTradedByPlayer: zeros(),
  };
}

/** Helper: bump an array index immutably. */
function bumpAt(arr: number[], i: number, delta = 1): number[] {
  if (i < 0 || i >= arr.length) return arr;
  const next = [...arr];
  next[i] = (next[i] ?? 0) + delta;
  return next;
}

/**
 * Folds a single combat round's outcome into match stats. Updates losses on
 * both sides, increments the battles counter for each participant, tracks the
 * biggest battle by combined losses, and (when captured) bumps the attacker's
 * captures counter. Pure: returns a new stats object.
 */
function recordCombatInStats(
  stats: MatchStats,
  lc: LastCombat,
  attackerIdx: number,
  defenderIdx: number | undefined
): MatchStats {
  const atkLoss = lc.attackerLoss ?? 0;
  const defLoss = lc.defenderLoss ?? 0;
  let next: MatchStats = {
    ...stats,
    battlesByPlayer: bumpAt(stats.battlesByPlayer, attackerIdx),
    attackerLossesByPlayer: bumpAt(stats.attackerLossesByPlayer, attackerIdx, atkLoss),
  };
  if (defenderIdx !== undefined && defenderIdx >= 0) {
    next = {
      ...next,
      battlesByPlayer: bumpAt(next.battlesByPlayer, defenderIdx),
      defenderLossesByPlayer: bumpAt(next.defenderLossesByPlayer, defenderIdx, defLoss),
    };
  }
  if (lc.captured) {
    next = { ...next, capturesByPlayer: bumpAt(next.capturesByPlayer, attackerIdx) };
  }
  const combined = atkLoss + defLoss;
  if (combined > 0 && (!next.biggestBattle || combined > next.biggestBattle.combinedLosses)) {
    next = {
      ...next,
      biggestBattle: {
        attackerIndex: attackerIdx,
        defenderIndex: defenderIdx ?? -1,
        fromTerritoryId: lc.fromTerritoryId,
        toTerritoryId: lc.toTerritoryId,
        combinedLosses: combined,
      },
    };
  }
  return next;
}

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

/**
 * Roll `count` dice from a mulberry32 stream. Returns the new cursor so the
 * caller can thread it back into the session. Sorted high-to-low so the
 * caller can pair off directly against the defender's rolls.
 *
 * The cursor is a single 32-bit unsigned integer; one call advances it
 * `count` times via `mulberry32`, which internally adds the magic constant
 * to its state on each draw. We re-derive the closed-over state by counting
 * draws and folding the final state back out — pragmatically we just run the
 * generator and capture state after.
 */
function rollDiceWith(cursor: number, count: number): { rolls: number[]; cursor: number } {
  let state = cursor >>> 0;
  const rolls: number[] = [];
  for (let i = 0; i < count; i++) {
    // Inline a single mulberry32 step so we can keep `state` outside the closure.
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const f = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    rolls.push(Math.floor(f * 6) + 1);
  }
  rolls.sort((a, b) => b - a);
  return { rolls, cursor: state };
}

/** 75%:1, 15%:2, 7%:3, 2%:4, 1%:5; uniform 0–99. Returns new cursor. */
function rollBonusSpinTroopsWith(cursor: number): { value: number; cursor: number } {
  let state = cursor >>> 0;
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const f = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  const r = Math.floor(f * 100);
  let value: number;
  if (r < 75) value = 1;
  else if (r < 90) value = 2;
  else if (r < 97) value = 3;
  else if (r < 99) value = 4;
  else value = 5;
  return { value, cursor: state };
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

/**
 * Marks the active player as having captured this turn (so they earn a card
 * draw at end of attack phase, when cards are enabled). Pure: returns a new
 * session whenever the flag flips on.
 */
function recordCaptureForCardDraw(session: GameSession, actorIndex: number): GameSession {
  if (!session.gameRules.cardsEnabled) return session;
  if (session.phase !== "playing" || !session.playing) return session;
  if (session.playing.activePlayerIndex !== actorIndex) return session;
  if (session.playing.earnedCardThisTurn) return session;
  return {
    ...session,
    playing: { ...session.playing, earnedCardThisTurn: true },
  };
}

/**
 * If `lastCombat.captured` removed the defender's last territory, transfers
 * the defender's entire hand to the attacker. Idempotent: only fires when the
 * defender truly has 0 territories *after* the capture.
 *
 * Note: per classic Risk the killer must "force trade" if their resulting
 * hand size is ≥5. We expose the killer's new hand size via the dossier so
 * the client can prompt them on their next reinforce sub-phase — the server
 * also auto-rejects non-trade actions in that state (see tryDeployReinforcement).
 */
function applyEliminationHandTransfer(
  session: GameSession,
  attackerIndex: number,
  lastCombat: LastCombat
): GameSession {
  if (!session.gameRules.cardsEnabled) return session;
  if (!session.hands) return session;
  if (!lastCombat.captured) return session;
  const victim = lastCombat.defenderPlayerIndex;
  if (victim === undefined || victim < 0 || victim === attackerIndex) return session;
  if (countOwned(session.territoryState, victim) > 0) return session;
  const victimHand = session.hands[victim] ?? [];
  if (victimHand.length === 0) return session;
  const nextHands = session.hands.map((h, i) => {
    if (i === attackerIndex) return [...h, ...victimHand];
    if (i === victim) return [];
    return h;
  });
  return { ...session, hands: nextHands };
}

/** Draws the top card and pushes it onto the player's hand; reshuffles discard if needed. */
function drawCardForPlayer(session: GameSession, playerIndex: number): GameSession {
  if (!session.gameRules.cardsEnabled) return session;
  if (!session.deck || !session.hands) return session;
  let deck = session.deck;
  let discard = session.discard ?? [];
  if (deck.length === 0 && discard.length > 0) {
    /** Distinct stream from `diceCursor` so a reshuffle's randomness doesn't
     *  depend on how many dice have been rolled. Folds in the player count so
     *  different match configurations reshuffle differently. */
    const seed = (session.matchSeed ^ (session.players.length * 0x9e3779b1)) >>> 0;
    const reshuffled = shuffleInPlace([...discard], mulberry32(seed));
    deck = reshuffled;
    discard = [];
  }
  if (deck.length === 0) return session;
  const top = deck[deck.length - 1]!;
  const newDeck = deck.slice(0, -1);
  const newHands = session.hands.map((h, i) => (i === playerIndex ? [...h, top] : h));
  return { ...session, deck: newDeck, hands: newHands, discard };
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
      earnedCardThisTurn: false,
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

/**
 * If win condition is `missions`, ends the match when any player has fulfilled
 * their mission. Iteration order is seat order so simultaneous fulfilments are
 * deterministic (lower seat wins). Returns the session unchanged otherwise.
 */
function finalizeMissionsIfWon(session: GameSession): GameSession {
  if (session.phase !== "playing") return session;
  if (session.gameRules.winCondition !== "missions") return session;
  if (!session.missions || session.missions.length !== session.players.length) return session;
  const isSeatOut = (idx: number): boolean => {
    const p = session.players[idx];
    if (!p) return true;
    return p.status === "eliminated" || p.status === "forfeited";
  };
  for (let i = 0; i < session.players.length; i++) {
    if (isSeatOut(i)) continue;
    const m = session.missions[i];
    if (!m) continue;
    if (missionAchieved(m, i, session.territoryState, isSeatOut)) {
      return {
        ...session,
        phase: "ended",
        winnerIndex: i,
        playing: undefined,
        setup: undefined,
        spinCreditNextTurn: undefined,
        lastCombat: session.lastCombat,
      };
    }
  }
  return session;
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
    /** Drop the victim's unplaced armies so setup never waits on an empty seat. */
    const deployRemaining = s.setup.deployRemaining.map((r, i) => (i === victimPlayerIndex ? 0 : r));
    s = { ...s, setup: { ...s.setup, deployRemaining } };
    s = deployRemaining.every((r) => r === 0)
      ? finishSetupBudgets(s, s.territoryState)
      : ensureSetupActivePlayerEligible(s);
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
  s = finalizeMissionsIfWon(s);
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
  if (!sorted.every((p) => p.profileApplied || p.isBot)) {
    return { ok: false, reason: "All players must confirm callsign and color." };
  }
  const players: InternalPlayer[] = sorted.map((p, i) => ({
    connectionId: p.connectionId,
    playerIndex: i,
    colorIndex: ((p.colorIndex % 6) + 6) % 6,
    displayName: p.displayName || "Recruit",
    connectedAt: p.connectedAt,
    status: "active",
    resumeToken: p.isBot ? "" : crypto.randomUUID(),
    ...(p.isBot ? { isBot: true, botDifficulty: p.botDifficulty ?? "recruit" } : {}),
  }));

  const gameRules = lobbySettingsToGameRules(lobbySettings);
  const total = gameRules.startingArmiesPerPlayer;

  /** When the host provided a non-empty seed string we hash it to int and
   *  reuse it across cards/missions/dice/bots; otherwise pull a fresh nonce
   *  so unseeded matches stay random per-room. */
  const matchSeed = resolveMatchSeed(lobbySettings.matchSeed);
  const rng = mulberry32(matchSeed);

  let deck: Card[] | undefined;
  let discard: Card[] | undefined;
  let hands: Card[][] | undefined;
  if (gameRules.cardsEnabled) {
    deck = shuffleInPlace(buildDeck(), rng);
    discard = [];
    hands = Array.from({ length: n }, () => []);
  }

  let missions: Mission[] | undefined;
  if (gameRules.winCondition === "missions") {
    missions = dealMissions(n, rng);
  }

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
    matchSeed,
    /** Dice cursor starts at matchSeed; cards/missions/bots each derive their
     *  own stream so consuming dice here doesn't shift those decisions. */
    diceCursor: matchSeed,
    matchStats: emptyMatchStats(n),
    ...(deck ? { deck } : {}),
    ...(discard ? { discard } : {}),
    ...(hands ? { hands } : {}),
    ...(missions ? { missions } : {}),
    ...(gameRules.cardsEnabled ? { setsTradedCount: 0 } : {}),
  };
  return { ok: true, session };
}

function activeConnection(session: GameSession, senderId: string): InternalPlayer | undefined {
  return session.players.find((p) => p.connectionId === senderId && p.status === "active");
}

/**
 * Resolves who is taking the action. `kind: "conn"` matches by socket id
 * (humans); `kind: "bot"` looks up a bot seat by its stable `playerIndex`
 * and bypasses the connectionId check entirely. Returns the active seat
 * or `undefined` if no eligible match.
 */
export type Actor =
  | { kind: "conn"; connectionId: string }
  | { kind: "bot"; playerIndex: number };

export function resolveActor(session: GameSession, actor: Actor): InternalPlayer | undefined {
  if (actor.kind === "conn") return activeConnection(session, actor.connectionId);
  const seat = session.players[actor.playerIndex];
  if (!seat || seat.status !== "active" || !seat.isBot) return undefined;
  return seat;
}

/**
 * Bot-side dispatch that mirrors `applyGameMessage` but identifies the
 * actor by stable `playerIndex` instead of `connectionId`. The engine
 * reducers already only consume the actor's `playerIndex` via
 * `activeConnection`, so we synthesise a sender id using the seat's
 * stored connection ("bot:<uuid>") and delegate. Returns the same shape
 * as `applyGameMessage`.
 */
export function applyBotGameMessage(
  session: GameSession,
  playerIndex: number,
  msg: ClientToServerMessage
): { ok: true; session: GameSession } | { ok: false; reason: string } {
  const seat = session.players[playerIndex];
  if (!seat || !seat.isBot || seat.status !== "active") {
    return { ok: false, reason: "Not a bot seat." };
  }
  return applyGameMessage(session, seat.connectionId, msg);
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
  let s = beginTurnAtReinforceOrSpin(withCredits, first);
  if (s.gameRules.winCondition === "missions") {
    s = finalizeMissionsIfWon(s);
  }
  return s;
}

/**
 * Leaves the current setup phase once every budget is spent. Claiming moves to
 * setupDeploy while empty regions remain; otherwise the match starts.
 */
function finishSetupBudgets(session: GameSession, ts: TerritoryPublicState): GameSession {
  const unclaimedLeft = TERRITORY_IDS.some((id) => ts[id].ownerIndex === -1);
  if (session.phase !== "setupClaim" || !unclaimedLeft) {
    return finalizePlayingSession(transitionToPlaying(session, ts));
  }
  /** Forfeited seats keep their regions but get no reserves to place. */
  const grants = session.players.map((p, i) => (playerIsCompeting(p) ? reinforceGrant(ts, i) : 0));
  return finalizePlayingSession({
    ...session,
    phase: "setupDeploy",
    territoryState: ts,
    setup: {
      activePlayerIndex: findNextWithArmies(grants, -1),
      deployRemaining: grants,
    },
    lastCombat: null,
  });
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
    return { ok: true, session: finishSetupBudgets(session, ts) };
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
  const { value: bonus, cursor: nextCursor } = rollBonusSpinTroopsWith(session.diceCursor);
  const nextSession: GameSession = {
    ...session,
    diceCursor: nextCursor,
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

/**
 * Trade a 3-card set during reinforce (or under forced conditions during
 * attack when handSize ≥ 5). Validates the set, awards the schedule bonus
 * (plus +2 to an owned territory matching one of the traded cards, when in
 * classic mode), and discards the spent cards.
 */
export function tryTradeCards(
  session: GameSession,
  senderId: string,
  cardIds: ReadonlyArray<string>
): { ok: true; session: GameSession } | { ok: false; reason: string } {
  if (session.phase !== "playing" || !session.playing) return { ok: false, reason: "Invalid phase." };
  if (!session.gameRules.cardsEnabled) return { ok: false, reason: "Cards are disabled this match." };
  if (!session.hands) return { ok: false, reason: "Cards are disabled this match." };
  const actor = activeConnection(session, senderId);
  if (!actor || actor.playerIndex !== session.playing.activePlayerIndex) {
    return { ok: false, reason: "Not your turn." };
  }
  const sub = session.playing.subPhase;
  if (sub !== "reinforce" && sub !== "spin") {
    // Mid-attack trades are allowed only under forced conditions (hand ≥ 5).
    const handSize = session.hands[actor.playerIndex]?.length ?? 0;
    if (sub !== "attack" || !mustForceTrade(handSize)) {
      return { ok: false, reason: "Trade only during reinforce." };
    }
  }
  if (cardIds.length !== 3) return { ok: false, reason: "Need exactly 3 cards." };

  const myHand = session.hands[actor.playerIndex] ?? [];
  const picked: Card[] = [];
  for (const id of cardIds) {
    const c = myHand.find((card) => card.id === id);
    if (!c) return { ok: false, reason: "Card not in your hand." };
    if (picked.some((p) => p.id === c.id)) return { ok: false, reason: "Duplicate card in set." };
    picked.push(c);
  }
  const validation = validateSet(picked);
  if (!validation.ok) return { ok: false, reason: validation.reason };

  const setsTraded = session.setsTradedCount ?? 0;
  const bonus = setBonus(session.gameRules.cardSetMode, setsTraded);

  // +2 to any owned territory pictured on a traded card (classic mode only).
  let extraTerritory: { id: string; delta: 2 } | null = null;
  if (session.gameRules.cardSetMode === "classic") {
    for (const c of picked) {
      if (c.kind !== "territory") continue;
      if (session.territoryState[c.territoryId]?.ownerIndex === actor.playerIndex) {
        extraTerritory = { id: c.territoryId, delta: 2 };
        break;
      }
    }
  }

  const pickedSet = new Set(cardIds);
  const newHand = myHand.filter((c) => !pickedSet.has(c.id));
  const newHands = session.hands.map((h, i) => (i === actor.playerIndex ? newHand : h));
  const newDiscard = [...(session.discard ?? []), ...picked];

  const newTerritoryState: TerritoryPublicState = extraTerritory
    ? {
        ...session.territoryState,
        [extraTerritory.id]: {
          ...session.territoryState[extraTerritory.id]!,
          armies: session.territoryState[extraTerritory.id]!.armies + extraTerritory.delta,
        },
      }
    : session.territoryState;

  const nextPlaying = session.playing
    ? {
        ...session.playing,
        reinforcementsRemaining: session.playing.reinforcementsRemaining + bonus,
      }
    : undefined;

  return {
    ok: true,
    session: finalizePlayingSession({
      ...session,
      hands: newHands,
      discard: newDiscard,
      setsTradedCount: setsTraded + 1,
      matchStats: {
        ...session.matchStats,
        cardsTradedByPlayer: bumpAt(session.matchStats.cardsTradedByPlayer, actor.playerIndex),
      },
      territoryState: newTerritoryState,
      playing: nextPlaying,
      lastCombat: null,
    }),
  };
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
  if (session.gameRules.cardsEnabled && session.hands) {
    const handSize = session.hands[actor.playerIndex]?.length ?? 0;
    if (mustForceTrade(handSize)) {
      return { ok: false, reason: `Trade a set first (${handSize}/${FORCED_TRADE_HAND_SIZE} cards in hand).` };
    }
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
  actorPlayerIndex: number,
  cursor: number
): {
  territoryState: TerritoryPublicState;
  lastCombat: LastCombat;
  pendingCapture: PendingCapture | undefined;
  cursor: number;
} {
  const atkArmies = ts[fromTerritoryId].armies;
  const defArmies = ts[toTerritoryId].armies;
  const defenderPlayerIndex = ownerOf(ts, toTerritoryId);
  const attackerDiceCount = Math.min(3, atkArmies - 1);
  const defenderDiceCount = Math.min(2, defArmies);
  const atk = rollDiceWith(cursor, attackerDiceCount);
  const def = rollDiceWith(atk.cursor, defenderDiceCount);
  const attackerRolls = atk.rolls;
  const defenderRolls = def.rolls;
  const nextCursor = def.cursor;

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
      cursor: nextCursor,
    };
  }

  return { territoryState: newTs, lastCombat, pendingCapture: undefined, cursor: nextCursor };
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
    claimed = recordCaptureForCardDraw(claimed, actor.playerIndex);
    return {
      ok: true,
      session: finalizePlayingSession(claimed),
    };
  }

  const defArmies = ts[toTerritoryId].armies;
  if (defArmies < 1) return { ok: false, reason: "Invalid defender armies." };

  const round = oneCombatRoundEnemy(ts, fromTerritoryId, toTerritoryId, actor.playerIndex, session.diceCursor);
  let nextSession: GameSession = {
    ...session,
    diceCursor: round.cursor,
    territoryState: round.territoryState,
    lastCombat: round.lastCombat,
    matchStats: recordCombatInStats(
      session.matchStats,
      round.lastCombat,
      actor.playerIndex,
      defIdx
    ),
    playing: round.pendingCapture
      ? { ...session.playing, pendingCapture: round.pendingCapture }
      : session.playing,
  };
  if (round.lastCombat.captured) {
    nextSession = recordTerritoryCaptureForSpinBonus(nextSession, actor.playerIndex);
    nextSession = recordCaptureForCardDraw(nextSession, actor.playerIndex);
    nextSession = applyEliminationHandTransfer(nextSession, actor.playerIndex, round.lastCombat);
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

    const round = oneCombatRoundEnemy(ts, fromTerritoryId, toTerritoryId, actor.playerIndex, current.diceCursor);
    current = {
      ...current,
      diceCursor: round.cursor,
      territoryState: round.territoryState,
      lastCombat: { ...round.lastCombat, fromTurbo: true },
      matchStats: recordCombatInStats(
        current.matchStats,
        round.lastCombat,
        actor.playerIndex,
        defIdx
      ),
      playing: round.pendingCapture
        ? { ...current.playing!, pendingCapture: round.pendingCapture }
        : current.playing,
    };
    if (round.pendingCapture) {
      let withCredit = recordTerritoryCaptureForSpinBonus(current, actor.playerIndex);
      withCredit = recordCaptureForCardDraw(withCredit, actor.playerIndex);
      withCredit = applyEliminationHandTransfer(withCredit, actor.playerIndex, round.lastCombat);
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
  let s: GameSession = {
    ...session,
    playing: {
      ...session.playing,
      subPhase: "fortify",
      hasFortified: false,
      pendingCapture: undefined,
    },
    lastCombat: null,
  };
  if (s.gameRules.cardsEnabled && session.playing.earnedCardThisTurn) {
    s = drawCardForPlayer(s, actor.playerIndex);
    if (s.playing) {
      s = { ...s, playing: { ...s.playing, earnedCardThisTurn: false } };
    }
  }
  return { ok: true, session: s };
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

  const cardCounts =
    session.gameRules.cardsEnabled && session.hands
      ? session.hands.map((h) => h.length)
      : undefined;
  const missionsReveal =
    session.phase === "ended" && session.gameRules.winCondition === "missions" && session.missions
      ? session.missions.map((m, i) => ({ playerIndex: i, mission: m }))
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
      ...(p.isBot
        ? { isBot: true, ...(p.botDifficulty ? { botDifficulty: p.botDifficulty } : {}) }
        : {}),
    })),
    territoryState: session.territoryState,
    setup: setupSnap,
    playing: playingSnap,
    lastCombat: session.lastCombat,
    winnerIndex: session.winnerIndex,
    ...(session.phase === "ended" ? { standings: buildStandings(session) } : {}),
    gameRules: session.gameRules,
    ...(cardCounts ? { cardCounts } : {}),
    ...(session.setsTradedCount !== undefined ? { setsTradedCount: session.setsTradedCount } : {}),
    ...(missionsReveal ? { missionsReveal } : {}),
    matchSeed: session.matchSeed,
    ...(session.gameRules.matchSeedSource
      ? { matchSeedSource: session.gameRules.matchSeedSource }
      : {}),
    matchStats: session.matchStats,
  };
}

/**
 * Builds the per-seat private dossier (hand + mission). PartyKit's index.ts
 * unicasts this whenever a seat's hand or mission changes (mirrors the
 * existing `seatSecret` pattern).
 */
export function seatDossierFor(
  session: GameSession,
  playerIndex: number
): SeatDossier | null {
  if (playerIndex < 0 || playerIndex >= session.players.length) return null;
  const hand = session.hands?.[playerIndex] ?? [];
  const mission = session.missions?.[playerIndex];
  if (!session.gameRules.cardsEnabled && !mission) return null;
  return {
    playerIndex,
    hand,
    ...(mission ? { mission } : {}),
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
    case "tradeCards":
      return tryTradeCards(session, senderId, msg.cardIds);
    case "resumeSeat":
      return { ok: false, reason: "Resume is handled on the server." };
    case "setName":
    case "setLobbyProfile":
    case "setLobbyGameSettings":
    case "startGame":
    case "returnToLobby":
      return { ok: false, reason: "Lobby-only message." };
    case "emote":
      // Stateless; handled by `index.ts` outside the engine.
      return { ok: false, reason: "Engine does not handle emotes." };
    default:
      return { ok: false, reason: "Unknown game action." };
  }
}

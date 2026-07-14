/**
 * Shared wire protocol between the Next.js client and PartyKit server.
 *
 * Single source of truth for phases, lobby settings, RoomSnapshot shape,
 * ClientToServerMessage / ServerToClientMessage unions, cards, missions, and
 * match stats. Both sides import from here so the socket contract cannot drift
 * silently. Domain rules live in `party/risk-engine.ts`; this file is types only.
 */
export type GamePhase = "lobby" | "setupClaim" | "setupDeploy" | "playing" | "ended";

export type PlayerStatus = "active" | "disconnected" | "forfeited" | "eliminated";

/**
 * AI opponent difficulty. Behaviour is implemented in `party/bot-policy.ts`
 * and is deterministic given the bot's RNG (so a re-run with the same seed
 * yields the same moves).
 */
export type BotDifficulty = "recruit" | "veteran" | "general";

/** Authoritative player row: order in array is join order; playerIndex is stable seat. */
export type PlayerPublic = {
  connectionId: string;
  playerIndex: number;
  colorIndex: number;
  displayName: string;
  connectedAt: number;
  status: PlayerStatus;
  /** Lobby: false until the client confirms callsign + color. In-game: always true. */
  profileApplied: boolean;
  /** Set when eliminated during play; used for end-game standings ordering. */
  eliminatedAt?: number;
  /** Server time (ms) when reconnect grace ends; only when status is disconnected. */
  reconnectDeadlineMs?: number;
  /** True for AI-controlled seats; renders as a "BOT" pill in the roster. */
  isBot?: boolean;
  /** Difficulty band for bot seats; only meaningful when `isBot` is true. */
  botDifficulty?: BotDifficulty;
};

/** ownerIndex -1 = unclaimed (during setup until the map is full). */
export type TerritoryPublicState = Record<string, { ownerIndex: number; armies: number }>;

export type PlayingSubPhase = "spin" | "reinforce" | "attack" | "fortify";

/** Populated while subPhase is reinforce; server-computed from territory control. */
export type ReinforceDetail = {
  /** max(2, floor(territoriesOwned / 3)) */
  fromTerritories: number;
  /** Sum of continent bonuses from fully owned continents */
  fromContinents: number;
  continents: { id: string; bonus: number }[];
};

export type LastCombat = {
  attackerRolls: number[];
  defenderRolls: number[];
  result: string;
  fromTerritoryId: string;
  toTerritoryId: string;
  /** Set when this snapshot is the final round of a server-side turbo burst (multi-roll). */
  fromTurbo?: boolean;
  /** Populated for dice combats (not unclaimed-claim flows). Used for client battle feedback. */
  attackerPlayerIndex?: number;
  defenderPlayerIndex?: number;
  captured?: boolean;
  attackerLoss?: number;
  defenderLoss?: number;
};

/** After capturing an enemy territory; armies on target are provisional until confirmed. */
export type PendingCapture = {
  fromTerritoryId: string;
  toTerritoryId: string;
  minMove: number;
  maxMove: number;
};

export type StandingRow = {
  rank: number;
  playerIndex: number;
  displayName: string;
};

/**
 * Risk-card bonus progression mode.
 * - "classic": 4, 6, 8, 10, 12, 15, then +5 per subsequent set ("escalating").
 * - "fixed": every set is worth a flat 8 armies (matches the "Mission" variant
 *   that pairs with mission win conditions in classic Risk).
 */
export type CardSetMode = "classic" | "fixed";

/**
 * Match win condition.
 * - "domination": world-domination only (existing behaviour).
 * - "missions": every player draws a private mission at game start; first to
 *   fulfil it wins. Domination + sole-survivor are still terminal fallbacks.
 */
export type WinCondition = "domination" | "missions";

/** Host-configurable match options in lobby; applied when the game starts. */
export type GameLobbySettings = {
  bonusSpinsEnabled: boolean;
  /** Captures required in one turn to earn a bonus spin next turn (same value as `spinBonusCapturesRequired` in play). */
  territoriesPerSpinBonus: number;
  /** Initial army pool per player during setup (claim/deploy). */
  startingArmiesPerPlayer: number;
  /** During setup claim: placements before the turn passes to the next player. */
  setupPlacementsPerTurn: number;
  /**
   * When true (default), the attack HUD starts with turbo (multi-roll) enabled; players can still toggle.
   * Set false for classic single-roll until each player turns turbo on.
   */
  turboAttackByDefault: boolean;
  /**
   * Opt-in: when on, the map pulses faint red rings on your borders where an
   * adjacent enemy stack outsizes yours by 2+ armies. Pure UX (computed
   * client-side); does not affect engine validation.
   */
  showThreatIndicators: boolean;
  /** When true (default), captures earn Risk cards and trades grant set bonuses. */
  cardsEnabled: boolean;
  /** Bonus schedule for traded sets. Ignored when `cardsEnabled` is false. */
  cardSetMode: CardSetMode;
  /** How the match ends. "missions" auto-disables card draws only if cards are off. */
  winCondition: WinCondition;
  /**
   * Optional user-facing match seed. When non-empty, the server derives a
   * deterministic PRNG from this string (hashed → uint32) and uses it for
   * dice rolls, bonus spins, card shuffles, mission dealing, and bot RNG.
   * When empty (the default) the server falls back to a random nonce.
   *
   * Drives the "Rematch — same seed" CTA on the game-over modal.
   */
  matchSeed?: string;
};

/** Applied rules for the current match (subset of lobby settings, normalized names). */
export type GameRules = {
  bonusSpinsEnabled: boolean;
  spinBonusCapturesRequired: number;
  startingArmiesPerPlayer: number;
  setupPlacementsPerTurn: number;
  turboAttackByDefault: boolean;
  showThreatIndicators: boolean;
  cardsEnabled: boolean;
  cardSetMode: CardSetMode;
  winCondition: WinCondition;
  /** User-supplied seed string (empty string when omitted). Carried so the
   *  game-over modal can offer a one-click "Rematch — same seed". */
  matchSeedSource: string;
};

export const DEFAULT_GAME_LOBBY_SETTINGS: GameLobbySettings = {
  bonusSpinsEnabled: true,
  territoriesPerSpinBonus: 1,
  startingArmiesPerPlayer: 8,
  setupPlacementsPerTurn: 1,
  turboAttackByDefault: true,
  showThreatIndicators: false,
  cardsEnabled: true,
  cardSetMode: "classic",
  winCondition: "domination",
  matchSeed: "",
};

/** Grace period for disconnected players to reconnect before forfeit. */
export const RECONNECT_GRACE_MS = 30_000;

export function lobbySettingsToGameRules(settings: GameLobbySettings): GameRules {
  return {
    bonusSpinsEnabled: settings.bonusSpinsEnabled,
    spinBonusCapturesRequired: settings.territoriesPerSpinBonus,
    startingArmiesPerPlayer: settings.startingArmiesPerPlayer,
    setupPlacementsPerTurn: settings.setupPlacementsPerTurn,
    turboAttackByDefault: settings.turboAttackByDefault,
    showThreatIndicators: settings.showThreatIndicators,
    cardsEnabled: settings.cardsEnabled,
    cardSetMode: settings.cardSetMode,
    winCondition: settings.winCondition,
    matchSeedSource: settings.matchSeed ?? "",
  };
}

export function mergeGameLobbySettings(
  current: GameLobbySettings,
  partial: Partial<GameLobbySettings>
): GameLobbySettings {
  return {
    bonusSpinsEnabled: partial.bonusSpinsEnabled ?? current.bonusSpinsEnabled,
    territoriesPerSpinBonus: partial.territoriesPerSpinBonus ?? current.territoriesPerSpinBonus,
    startingArmiesPerPlayer: partial.startingArmiesPerPlayer ?? current.startingArmiesPerPlayer,
    setupPlacementsPerTurn: partial.setupPlacementsPerTurn ?? current.setupPlacementsPerTurn,
    turboAttackByDefault: partial.turboAttackByDefault ?? current.turboAttackByDefault,
    showThreatIndicators: partial.showThreatIndicators ?? current.showThreatIndicators,
    cardsEnabled: partial.cardsEnabled ?? current.cardsEnabled,
    cardSetMode: partial.cardSetMode ?? current.cardSetMode,
    winCondition: partial.winCondition ?? current.winCondition,
    matchSeed: partial.matchSeed ?? current.matchSeed,
  };
}

/**
 * Risk-card symbol. Maps to the classic infantry / cavalry / artillery icons
 * plus a wild symbol used only by the two wild cards in the deck.
 */
export type CardSymbol = "infantry" | "cavalry" | "artillery" | "wild";

/**
 * A single Risk card. Territory cards reference an existing `territoryId`;
 * the two wild cards in the deck use `kind: "wild"` and have no territory.
 */
export type Card =
  | { id: string; kind: "territory"; territoryId: string; symbol: Exclude<CardSymbol, "wild"> }
  | { id: string; kind: "wild"; symbol: "wild" };

/**
 * Mission win conditions. Six variants, dealt at game start when the host
 * enables the missions gamemode. See the engine for the exact predicates.
 */
export type Mission =
  | { id: string; kind: "hold_two_continents"; continents: [string, string] }
  | { id: string; kind: "hold_two_continents_plus_one"; continents: [string, string] }
  | { id: string; kind: "hold_24_territories" }
  | { id: string; kind: "hold_18_territories_two_armies" }
  | { id: string; kind: "eliminate_seat"; targetPlayerIndex: number }
  | { id: string; kind: "hold_three_continents" };

/**
 * Per-seat private payload (hand + mission). Mirrors the existing `seatSecret`
 * unicast pattern: only the owning seat ever receives the actual cards.
 */
export type SeatDossier = {
  /** Stable index of the receiving seat (server validates routing). */
  playerIndex: number;
  hand: Card[];
  mission?: Mission;
};

/**
 * Accumulated per-match counters. Index aligns with `players` in the
 * snapshot. Updated by the engine after every relevant action and surfaced on
 * the snapshot so the post-match debrief (and the live HUD if we want it
 * there later) can render without round-tripping.
 *
 * `dice-luck` is left for the client to derive from these counters:
 * `(defenderLossesInflicted - attackerLossesSuffered) / battles` is a fine
 * coarse signal without baking probability tables into the engine.
 */
export type MatchStats = {
  /** Territories captured this match, counted on the move that took ownership. */
  capturesByPlayer: number[];
  /** Battles (one engine combat round) the seat fought, on either side. */
  battlesByPlayer: number[];
  /** Total attacker losses suffered by this seat in offensive combats. */
  attackerLossesByPlayer: number[];
  /** Total defender losses inflicted on this seat when defending. */
  defenderLossesByPlayer: number[];
  /** Number of completed card-set trades by this seat. */
  cardsTradedByPlayer: number[];
  /**
   * Largest single combat by combined losses. Tracks the headline scrap so
   * the debrief can spotlight "Biggest battle: Egypt vs East Africa, 14
   * armies down".
   */
  biggestBattle?: {
    attackerIndex: number;
    defenderIndex: number;
    fromTerritoryId: string;
    toTerritoryId: string;
    combinedLosses: number;
  };
};

export type RoomSnapshot = {
  roomId: string;
  revision: number;
  phase: GamePhase;
  hostConnectionId: string | null;
  players: PlayerPublic[];
  territoryState: TerritoryPublicState;
  setup?: {
    activePlayerIndex: number;
    deployRemaining: number[];
    /** During setupClaim: placements remaining before the turn passes. Omitted in setupDeploy. */
    placementsRemainingThisTurn?: number;
    /** During setupDeploy: breakdown for the active player's grant (matches deploy budget). */
    reinforceDetail?: ReinforceDetail;
  };
  playing?: {
    activePlayerIndex: number;
    subPhase: PlayingSubPhase;
    reinforcementsRemaining: number;
    /** Legacy field; fortify phase allows multiple moves per turn. */
    hasFortified: boolean;
    /** Set when subPhase is reinforce; explains reinforcementsRemaining. */
    reinforceDetail?: ReinforceDetail;
    /** Enemy capture: adjust armies with confirmCaptureMove before other attacks. */
    pendingCapture?: PendingCapture;
    /** Set after resolving bonus spin until first deploy or next turn; used for wheel animation. */
    lastSpinBonus?: number;
    /** Active player's territory captures this turn (toward spin bonus). Resets each turn start. */
    capturesTowardSpinBonus?: number;
    /** Captures required this turn to unlock next-turn spin bonus (matches server rule). */
    spinBonusCaptureTarget?: number;
  };
  lastCombat: LastCombat | null;
  winnerIndex: number | null;
  /** Populated when phase is ended: 1st = winner, then by elimination order. */
  standings?: StandingRow[];
  /** Lobby only: host match settings visible to all clients. */
  lobbyGameSettings?: GameLobbySettings;
  /** In-match rules (setup through ended) for HUD / consistency. */
  gameRules?: GameRules;
  /** Public per-seat hand sizes (index aligns with `players`). Only present while cards are enabled in-match. */
  cardCounts?: number[];
  /** Number of completed card trades so far this match (drives "next set" preview in the dossier). */
  setsTradedCount?: number;
  /** End-of-match mission reveal (debrief). Empty/absent if the match did not use missions. */
  missionsReveal?: { playerIndex: number; mission: Mission }[];
  /**
   * The integer seed that governed this match (dice, spins, cards, missions,
   * bot RNG). Exposed so clients can show "Match seed #N" and offer
   * "Rematch — same seed" without round-tripping back to the server.
   */
  matchSeed?: number;
  /**
   * The user-facing seed string the host entered in the lobby (if any). When
   * present, "Rematch — same seed" feeds it straight back into the next
   * match's lobby settings.
   */
  matchSeedSource?: string;
  /** Accumulated match counters (battles, captures, cards, biggest battle). */
  matchStats?: MatchStats;
};

/**
 * Stable emote glyph identifiers. Adding a new emote is safe (old clients
 * render an unknown id as a generic glyph); removing or repurposing one is a
 * breaking change.
 */
export type EmoteId =
  | "gg"
  | "salute"
  | "taunt"
  | "cunning"
  | "mercy"
  | "steady"
  | "banzai"
  | "curse";

export const EMOTE_IDS: ReadonlyArray<EmoteId> = [
  "gg",
  "salute",
  "taunt",
  "cunning",
  "mercy",
  "steady",
  "banzai",
  "curse",
];

export type ClientToServerMessage =
  | { type: "setName"; name: string }
  /** Lobby: set callsign and color (colorIndex 0–5; omit for default by join order). */
  | { type: "setLobbyProfile"; name: string; colorIndex?: number }
  /** Lobby (host only): merge partial match settings. */
  | { type: "setLobbyGameSettings"; settings: Partial<GameLobbySettings> }
  | { type: "startGame" }
  /** `count` applies only when claiming an unclaimed region during setupClaim (default 1). */
  | { type: "claimTerritory"; territoryId: string; count?: number }
  | { type: "placeSetupArmy"; territoryId: string }
  | { type: "deployReinforcement"; territoryId: string; count: number }
  | { type: "attack"; fromTerritoryId: string; toTerritoryId: string }
  | { type: "turboAttack"; fromTerritoryId: string; toTerritoryId: string }
  | {
      type: "confirmCaptureMove";
      fromTerritoryId: string;
      toTerritoryId: string;
      count: number;
    }
  | { type: "endAttacks" }
  | { type: "fortify"; fromTerritoryId: string; toTerritoryId: string; count: number }
  | { type: "endFortify" }
  /** Playing (active player only): roll bonus troops after spin phase. */
  | { type: "resolveBonusSpin" }
  /** Host only: clear match and return everyone to lobby. */
  | { type: "returnToLobby" }
  /** Surrender the current match; connection stays open for spectating. */
  | { type: "forfeit" }
  /** Reclaim seat after disconnect using token from seatSecret (in-match). */
  | { type: "resumeSeat"; resumeToken: string }
  /**
   * Any seated player (lobby or in-match). Server rate-limits per seat; never
   * mutates `gameSession` or bumps `revision`; broadcast as `emoteBroadcast`.
   */
  | { type: "emote"; emoteId: EmoteId }
  /**
   * Active player only, during own reinforce sub-phase. `cardIds` is a length-3
   * subset of the sender's hand. Server validates set validity, adds the
   * appropriate bonus to `reinforcementsRemaining`, and discards the cards.
   */
  | { type: "tradeCards"; cardIds: [string, string, string] }
  /**
   * Host only, lobby only. Inserts a new bot seat at the next available index
   * with the requested difficulty. Server caps the lobby at 6 seats total.
   */
  | { type: "addBot"; difficulty: BotDifficulty }
  /**
   * Host only, lobby only. Removes the bot seat at `playerIndex`. Humans
   * cannot be removed via this message — they leave by disconnecting.
   */
  | { type: "removeBot"; playerIndex: number };

export type ServerToClientMessage =
  | { type: "snapshot"; snapshot: RoomSnapshot }
  | { type: "assignedId"; connectionId: string }
  | { type: "actionRejected"; reason: string }
  /** Unicast only: never broadcast; used to persist reconnect token client-side. */
  | { type: "seatSecret"; resumeToken: string; playerIndex: number }
  /** Broadcast: emote bursts (does not bump `revision` or mutate game state). */
  | { type: "emoteBroadcast"; playerIndex: number; emoteId: EmoteId; atMs: number }
  /** Unicast: refreshed private payload (hand + mission) for the receiving seat. */
  | { type: "seatDossier"; dossier: SeatDossier };

/** @deprecated Use PlayerPublic: kept for gradual migration */
export type RoomPlayerStub = Pick<PlayerPublic, "connectionId" | "connectedAt" | "displayName">;

export type GamePhase = "lobby" | "setupClaim" | "setupDeploy" | "playing" | "ended";

export type PlayerStatus = "active" | "disconnected" | "forfeited" | "eliminated";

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
};

/** Applied rules for the current match (subset of lobby settings, normalized names). */
export type GameRules = {
  bonusSpinsEnabled: boolean;
  spinBonusCapturesRequired: number;
  startingArmiesPerPlayer: number;
  setupPlacementsPerTurn: number;
  turboAttackByDefault: boolean;
  showThreatIndicators: boolean;
};

export const DEFAULT_GAME_LOBBY_SETTINGS: GameLobbySettings = {
  bonusSpinsEnabled: true,
  territoriesPerSpinBonus: 1,
  startingArmiesPerPlayer: 8,
  setupPlacementsPerTurn: 1,
  turboAttackByDefault: true,
  showThreatIndicators: false,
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
  };
}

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
  | { type: "emote"; emoteId: EmoteId };

export type ServerToClientMessage =
  | { type: "snapshot"; snapshot: RoomSnapshot }
  | { type: "assignedId"; connectionId: string }
  | { type: "actionRejected"; reason: string }
  /** Unicast only: never broadcast; used to persist reconnect token client-side. */
  | { type: "seatSecret"; resumeToken: string; playerIndex: number }
  /** Broadcast: emote bursts (does not bump `revision` or mutate game state). */
  | { type: "emoteBroadcast"; playerIndex: number; emoteId: EmoteId; atMs: number };

/** @deprecated Use PlayerPublic: kept for gradual migration */
export type RoomPlayerStub = Pick<PlayerPublic, "connectionId" | "connectedAt" | "displayName">;

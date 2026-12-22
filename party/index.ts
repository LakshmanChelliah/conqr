/**
 * PartyServer room entrypoint — authoritative multiplayer orchestration.
 * Runs as a Cloudflare Worker with one Durable Object per room.
 *
 * Flow:
 *   1. Connections join a room id (from the URL). Humans take lobby seats;
 *      `?spectator=1` watches without seating.
 *   2. Host configures lobby settings / bots; `startGame` builds a GameSession.
 *   3. Every client intent is parsed, validated, and applied via risk-engine
 *      reducers; the room then broadcasts a RoomSnapshot (plus private dossiers).
 *   4. Bots tick on a jittered timer; dice / shuffle / missions use server RNG.
 *
 * Invariants: only the active seat may take turn actions; randomness never
 * runs on the client; reconnect grace + resume tokens reclaim seats.
 */
import { routePartykitRequest, Server, type Connection, type ConnectionContext, type WSMessage } from "partyserver";
import { createEmoteRateLimiter, type EmoteRateLimiter } from "./emote-rate-limiter";
import { runBotTurnTick } from "./bot-policy";
import { mulberry32, nonceSeed } from "./rng";
import {
  applyBotGameMessage,
  applyForfeitEffects,
  applyGameMessage,
  emptyTerritoryState,
  markPlayerForfeitedAtPlayerIndex,
  markPlayerDisconnected,
  resumeSeatByToken,
  seatDossierFor,
  sessionToSnapshot,
  tryStartGame,
  type GameSession,
  type LobbyRow,
} from "./risk-engine";
import {
  DEFAULT_GAME_LOBBY_SETTINGS,
  EMOTE_IDS,
  mergeGameLobbySettings,
  RECONNECT_GRACE_MS,
  type BotDifficulty,
  type ClientToServerMessage,
  type EmoteId,
  type GameLobbySettings,
  type PlayerPublic,
  type RoomSnapshot,
  type ServerToClientMessage,
} from "../src/types/game-room";
import { lobbyRowToPlayerPublic } from "./lobby-public";

const MAX_NAME_LENGTH = 24;
/** Hard cap on how many seats (humans + bots) the room accepts. */
const MAX_SEATS = 6;
/** Min / max delay between bot ticks; randomised per tick so play feels human. */
const BOT_TICK_MIN_MS = 700;
const BOT_TICK_MAX_MS = 1700;
/** Pool of callsigns assigned round-robin when a bot is added. */
const BOT_CALLSIGN_POOL: readonly string[] = [
  "CPU Alpha",
  "CPU Bravo",
  "Iron Vasquez",
  "Cmdr. K-9",
  "Lt. Atlas",
  "Maj. Rook",
  "Sgt. Cipher",
  "Col. Echo",
];
/** Available bot difficulties; used by sanitiser. */
const BOT_DIFFICULTIES: ReadonlySet<BotDifficulty> = new Set<BotDifficulty>(["recruit", "veteran", "general"]);

/** Window (ms) over which `EMOTE_RATE_LIMIT_MAX` is enforced per seat. */
const EMOTE_RATE_LIMIT_WINDOW_MS = 10_000;
const EMOTE_RATE_LIMIT_MAX = 4;
const EMOTE_ID_SET: ReadonlySet<string> = new Set(EMOTE_IDS);

/** Cap on the host's seed string. Long inputs are pure UX noise. */
const MAX_SEED_LENGTH = 48;

function sanitizeLobbySettings(s: GameLobbySettings): GameLobbySettings {
  const clamp = (v: number, lo: number, hi: number) =>
    Math.min(hi, Math.max(lo, Math.floor(Number.isFinite(v) ? v : lo)));
  const cardSetMode = s.cardSetMode === "fixed" ? "fixed" : "classic";
  const winCondition = s.winCondition === "missions" ? "missions" : "domination";
  /** Strip control chars and clamp length; empty string ⇒ random nonce at startGame. */
  const matchSeed =
    typeof s.matchSeed === "string"
      ? s.matchSeed.trim().replace(/[\u0000-\u001f]/g, "").slice(0, MAX_SEED_LENGTH)
      : "";
  return {
    bonusSpinsEnabled: Boolean(s.bonusSpinsEnabled),
    territoriesPerSpinBonus: clamp(s.territoriesPerSpinBonus, 1, 10),
    startingArmiesPerPlayer: clamp(s.startingArmiesPerPlayer, 1, 99),
    setupPlacementsPerTurn: clamp(s.setupPlacementsPerTurn, 1, 10),
    /** Default true when omitted (older persisted snapshots). */
    turboAttackByDefault: s.turboAttackByDefault !== false,
    showThreatIndicators: Boolean(s.showThreatIndicators),
    /** Default true when omitted (older persisted snapshots). */
    cardsEnabled: s.cardsEnabled !== false,
    cardSetMode,
    winCondition,
    matchSeed,
  };
}

function sanitizeName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  let s = raw.trim().replace(/[\r\n]+/g, " ").replace(/\s+/g, " ");
  if (s.length > MAX_NAME_LENGTH) s = s.slice(0, MAX_NAME_LENGTH);
  return s;
}

function parseClientMessage(raw: string): ClientToServerMessage | null {
  try {
    const data = JSON.parse(raw) as unknown;
    if (!data || typeof data !== "object" || !("type" in data)) return null;
    const t = (data as { type: unknown }).type;
    if (t === "setName") {
      const name = (data as { name?: unknown }).name;
      return { type: "setName", name: typeof name === "string" ? name : "" };
    }
    if (t === "setLobbyProfile") {
      const name = (data as { name?: unknown }).name;
      const colorIndex = (data as { colorIndex?: unknown }).colorIndex;
      const msg: ClientToServerMessage = {
        type: "setLobbyProfile",
        name: typeof name === "string" ? name : "",
      };
      if (typeof colorIndex === "number" && Number.isFinite(colorIndex)) {
        return { ...msg, colorIndex: Math.floor(colorIndex) };
      }
      return msg;
    }
    if (t === "setLobbyGameSettings") {
      const settings = (data as { settings?: unknown }).settings;
      if (!settings || typeof settings !== "object") return null;
      return { type: "setLobbyGameSettings", settings: settings as Partial<GameLobbySettings> };
    }
    if (t === "startGame") return { type: "startGame" };
    if (t === "claimTerritory") {
      const territoryId = (data as { territoryId?: unknown }).territoryId;
      const count = (data as { count?: unknown }).count;
      if (typeof territoryId !== "string") return null;
      if (typeof count === "number" && Number.isFinite(count)) {
        return { type: "claimTerritory", territoryId, count: Math.floor(count) };
      }
      return { type: "claimTerritory", territoryId };
    }
    if (t === "placeSetupArmy") {
      const territoryId = (data as { territoryId?: unknown }).territoryId;
      return typeof territoryId === "string" ? { type: "placeSetupArmy", territoryId } : null;
    }
    if (t === "deployReinforcement") {
      const territoryId = (data as { territoryId?: unknown }).territoryId;
      const count = (data as { count?: unknown }).count;
      if (typeof territoryId === "string" && typeof count === "number" && Number.isFinite(count)) {
        return { type: "deployReinforcement", territoryId, count: Math.floor(count) };
      }
      return null;
    }
    if (t === "attack") {
      const fromTerritoryId = (data as { fromTerritoryId?: unknown }).fromTerritoryId;
      const toTerritoryId = (data as { toTerritoryId?: unknown }).toTerritoryId;
      if (typeof fromTerritoryId === "string" && typeof toTerritoryId === "string") {
        return { type: "attack", fromTerritoryId, toTerritoryId };
      }
      return null;
    }
    if (t === "turboAttack") {
      const fromTerritoryId = (data as { fromTerritoryId?: unknown }).fromTerritoryId;
      const toTerritoryId = (data as { toTerritoryId?: unknown }).toTerritoryId;
      if (typeof fromTerritoryId === "string" && typeof toTerritoryId === "string") {
        return { type: "turboAttack", fromTerritoryId, toTerritoryId };
      }
      return null;
    }
    if (t === "confirmCaptureMove") {
      const fromTerritoryId = (data as { fromTerritoryId?: unknown }).fromTerritoryId;
      const toTerritoryId = (data as { toTerritoryId?: unknown }).toTerritoryId;
      const count = (data as { count?: unknown }).count;
      if (
        typeof fromTerritoryId === "string" &&
        typeof toTerritoryId === "string" &&
        typeof count === "number" &&
        Number.isFinite(count)
      ) {
        return {
          type: "confirmCaptureMove",
          fromTerritoryId,
          toTerritoryId,
          count: Math.floor(count),
        };
      }
      return null;
    }
    if (t === "endAttacks") return { type: "endAttacks" };
    if (t === "fortify") {
      const fromTerritoryId = (data as { fromTerritoryId?: unknown }).fromTerritoryId;
      const toTerritoryId = (data as { toTerritoryId?: unknown }).toTerritoryId;
      const count = (data as { count?: unknown }).count;
      if (
        typeof fromTerritoryId === "string" &&
        typeof toTerritoryId === "string" &&
        typeof count === "number" &&
        Number.isFinite(count)
      ) {
        return { type: "fortify", fromTerritoryId, toTerritoryId, count: Math.floor(count) };
      }
      return null;
    }
    if (t === "endFortify") return { type: "endFortify" };
    if (t === "resolveBonusSpin") return { type: "resolveBonusSpin" };
    if (t === "returnToLobby") return { type: "returnToLobby" };
    if (t === "forfeit") return { type: "forfeit" };
    if (t === "tradeCards") {
      const rawIds = (data as { cardIds?: unknown }).cardIds;
      if (!Array.isArray(rawIds) || rawIds.length !== 3) return null;
      if (!rawIds.every((id) => typeof id === "string" && id.length > 0)) return null;
      return { type: "tradeCards", cardIds: [rawIds[0]!, rawIds[1]!, rawIds[2]!] as [string, string, string] };
    }
    if (t === "addBot") {
      const difficulty = (data as { difficulty?: unknown }).difficulty;
      if (typeof difficulty !== "string" || !BOT_DIFFICULTIES.has(difficulty as BotDifficulty)) {
        return null;
      }
      return { type: "addBot", difficulty: difficulty as BotDifficulty };
    }
    if (t === "removeBot") {
      const playerIndex = (data as { playerIndex?: unknown }).playerIndex;
      if (typeof playerIndex !== "number" || !Number.isFinite(playerIndex)) return null;
      return { type: "removeBot", playerIndex: Math.floor(playerIndex) };
    }
    if (t === "resumeSeat") {
      const resumeToken = (data as { resumeToken?: unknown }).resumeToken;
      return typeof resumeToken === "string"
        ? { type: "resumeSeat", resumeToken }
        : null;
    }
    if (t === "emote") {
      const emoteId = (data as { emoteId?: unknown }).emoteId;
      if (typeof emoteId !== "string") return null;
      if (!EMOTE_ID_SET.has(emoteId)) return null;
      return { type: "emote", emoteId: emoteId as EmoteId };
    }
    return null;
  } catch {
    return null;
  }
}

interface Env extends Cloudflare.Env {
  /** Binding name `Main` maps to the `/parties/main/:room` URL partysocket uses. */
  Main: DurableObjectNamespace<Main>;
}

/**
 * Hibernation stays off (the default): match state lives in memory, so the
 * object must stay loaded for as long as anyone is connected.
 */
export class Main extends Server<Env> {
  private revision = 0;
  /** Pre-game connections */
  private lobby = new Map<string, LobbyRow>();
  private hostConnectionId: string | null = null;
  private gameSession: GameSession | null = null;
  private lobbyGameSettings: GameLobbySettings = DEFAULT_GAME_LOBBY_SETTINGS;
  /** Sliding-window emote rate limiter; seat key is connectionId in lobby and playerIndex.toString() in-match. */
  private emoteLimiter: EmoteRateLimiter = createEmoteRateLimiter({
    windowMs: EMOTE_RATE_LIMIT_WINDOW_MS,
    max: EMOTE_RATE_LIMIT_MAX,
  });
  /**
   * Last seatDossier digest sent per seat, keyed by `playerIndex`. Used to
   * skip redundant unicasts when the seat's hand/mission hasn't changed.
   */
  private lastDossierDigest = new Map<number, string>();
  /**
   * Active alarm metadata. Alarms multiplex two kinds of wakeups —
   * reconnect-grace expiry and bot turn ticks. Whichever has the earliest
   * deadline owns the next storage alarm; on wake we re-evaluate.
   */
  private nextAlarmKind: "reconnect" | "bot" | null = null;
  private nextAlarmDeadlineMs: number | null = null;
  /** Per-bot deterministic RNG; survives reseats inside the same match. */
  private botRng = new Map<number, () => number>();
  /** Round-robin pointer into the bot callsign pool for new bots. */
  private nextBotCallsignIdx = 0;
  /**
   * Connections that joined with `?spectator=1`. They receive snapshots like
   * any other socket but are never added to the lobby or to a player seat, so
   * the host can share a read-only link without consuming a seat. Tracked here
   * so `onClose` can avoid logging them as unexpected disconnects.
   */
  private spectatorIds = new Set<string>();

  /**
   * After any mutation, recompute each seated player's private dossier and
   * unicast it iff it changed (hand length / contents / mission). Mirrors the
   * existing seatSecret unicast pattern.
   *
   * `force` resends even when the digest matches — used after seat resume so
   * the reconnecting client always gets fresh state.
   */
  private dispatchSeatDossiers(force = false) {
    if (!this.gameSession) return;
    const conns = [...this.getConnections()];
    for (const p of this.gameSession.players) {
      const dossier = seatDossierFor(this.gameSession, p.playerIndex);
      if (!dossier) continue;
      const digest = JSON.stringify(dossier);
      const prior = this.lastDossierDigest.get(p.playerIndex);
      if (!force && prior === digest) continue;
      this.lastDossierDigest.set(p.playerIndex, digest);
      if (!p.connectionId) continue;
      const conn = conns.find((c) => c.id === p.connectionId);
      if (!conn) continue;
      const msg: ServerToClientMessage = { type: "seatDossier", dossier };
      conn.send(JSON.stringify(msg));
    }
  }

  private sortedLobby(): LobbyRow[] {
    return [...this.lobby.values()].sort((a, b) => a.connectedAt - b.connectedAt);
  }

  private syncHostFromLobby() {
    const rows = this.sortedLobby();
    this.hostConnectionId = rows[0]?.connectionId ?? null;
  }

  private bump() {
    this.revision += 1;
  }

  private snapshot(): RoomSnapshot {
    if (!this.gameSession) {
      const rows = this.sortedLobby();
      const players: PlayerPublic[] = rows.map((r, i) => lobbyRowToPlayerPublic(r, i));
      return {
        roomId: this.name,
        revision: this.revision,
        phase: "lobby",
        hostConnectionId: this.hostConnectionId,
        players,
        territoryState: emptyTerritoryState(),
        lastCombat: null,
        winnerIndex: null,
        lobbyGameSettings: this.lobbyGameSettings,
      };
    }
    return sessionToSnapshot(this.gameSession, this.revision);
  }

  private broadcastSnapshot() {
    const msg: ServerToClientMessage = { type: "snapshot", snapshot: this.snapshot() };
    this.broadcast(JSON.stringify(msg));
  }

  /**
   * Computes the next wake from reconnect-grace expiries and pending bot
   * ticks, stores the discriminator + deadline, and arms the storage alarm.
   * Always called after any mutation that might shift either deadline.
   */
  private async scheduleNextAlarm() {
    if (!this.gameSession) {
      this.nextAlarmKind = null;
      this.nextAlarmDeadlineMs = null;
      await this.ctx.storage.deleteAlarm();
      return;
    }
    const reconnectDeadlines = this.gameSession.players
      .filter((p) => p.status === "disconnected" && p.reconnectDeadlineMs != null)
      .map((p) => p.reconnectDeadlineMs!);
    const reconnectAt = reconnectDeadlines.length > 0 ? Math.min(...reconnectDeadlines) : null;

    const botDeadline = this.computeNextBotDeadline();

    let kind: "reconnect" | "bot" | null = null;
    let at: number | null = null;
    if (reconnectAt !== null && (botDeadline === null || reconnectAt <= botDeadline)) {
      kind = "reconnect";
      at = reconnectAt;
    } else if (botDeadline !== null) {
      kind = "bot";
      at = botDeadline;
    }
    this.nextAlarmKind = kind;
    this.nextAlarmDeadlineMs = at;
    if (at === null) {
      await this.ctx.storage.deleteAlarm();
    } else {
      await this.ctx.storage.setAlarm(at);
    }
  }

  /**
   * Bot wake-up: when the active player is a bot we need to tick their turn
   * after a small randomised delay. Returns the deadline (ms epoch) or null
   * if there's no bot to schedule.
   */
  private computeNextBotDeadline(): number | null {
    const s = this.gameSession;
    if (!s) return null;
    const activeIndex =
      s.setup?.activePlayerIndex ??
      s.playing?.activePlayerIndex ??
      null;
    if (activeIndex === null) return null;
    const seat = s.players[activeIndex];
    if (!seat?.isBot || seat.status !== "active") return null;
    /** Random jitter so the bot doesn't feel snappy/uncanny. */
    const jitter = Math.floor(BOT_TICK_MIN_MS + Math.random() * (BOT_TICK_MAX_MS - BOT_TICK_MIN_MS));
    return Date.now() + jitter;
  }

  /** Retrieves or lazily creates the per-bot deterministic RNG. */
  private rngForBot(playerIndex: number): () => number {
    const cached = this.botRng.get(playerIndex);
    if (cached) return cached;
    const seed = (this.gameSession?.matchSeed ?? nonceSeed()) ^ ((playerIndex + 1) * 0x9e3779b1);
    const r = mulberry32(seed >>> 0);
    this.botRng.set(playerIndex, r);
    return r;
  }

  /** Runs one tick of the bot policy and applies the resulting action. */
  private async tickBotIfActive() {
    const s = this.gameSession;
    if (!s) return;
    const activeIndex =
      s.setup?.activePlayerIndex ??
      s.playing?.activePlayerIndex ??
      null;
    if (activeIndex === null) return;
    const seat = s.players[activeIndex];
    if (!seat?.isBot || seat.status !== "active") return;
    const rng = this.rngForBot(activeIndex);
    const action = runBotTurnTick(s, activeIndex, rng);
    if (!action) {
      /** Defensive: no action ⇒ nothing to do this tick, don't reschedule. */
      return;
    }
    const result = applyBotGameMessage(s, activeIndex, action);
    if (!result.ok) {
      console.warn("[risk] bot action rejected:", action.type, result.reason);
      return;
    }
    this.gameSession = result.session;
    this.bump();
    this.broadcastSnapshot();
    this.dispatchSeatDossiers();
    await this.scheduleNextAlarm();
  }

  onConnect(conn: Connection, ctx: ConnectionContext) {
    /**
     * Spectator connections opt in via `?spectator=1` (or `as=spectator`) on
     * the websocket query string. They never take a seat — they're tracked in
     * `spectatorIds` purely to silence the unknown-disconnect log later — and
     * receive the same broadcast snapshots as players so the board renders
     * read-only.
     */
    let isSpectator = false;
    try {
      const url = new URL(ctx.request.url);
      const flag = url.searchParams.get("spectator") ?? url.searchParams.get("as");
      isSpectator = flag === "1" || flag === "true" || flag === "spectator";
    } catch {
      isSpectator = false;
    }

    if (isSpectator) {
      this.spectatorIds.add(conn.id);
    } else if (!this.gameSession) {
      this.lobby.set(conn.id, {
        connectionId: conn.id,
        connectedAt: Date.now(),
        displayName: "",
        colorIndex: 0,
        profileApplied: false,
      });
      this.syncHostFromLobby();
    }
    this.bump();

    const assign: ServerToClientMessage = { type: "assignedId", connectionId: conn.id };
    conn.send(JSON.stringify(assign));

    this.broadcastSnapshot();
  }

  async onClose(conn: Connection) {
    const wasSpectator = this.spectatorIds.delete(conn.id);

    if (!this.gameSession) {
      this.lobby.delete(conn.id);
      this.syncHostFromLobby();
      this.bump();
      this.broadcastSnapshot();
      return;
    }

    const victim = this.gameSession.players.find((p) => p.connectionId === conn.id);
    if (victim && victim.status === "active") {
      const deadline = Date.now() + RECONNECT_GRACE_MS;
      const next = markPlayerDisconnected(this.gameSession, conn.id, deadline);
      if (next) {
        this.gameSession = next;
        console.warn("[risk] player disconnected; reconnect grace", victim.playerIndex, deadline);
      }
    } else if (victim) {
      console.warn("[risk] disconnect (non-active seat)", victim.playerIndex);
    } else if (wasSpectator) {
      console.warn("[risk] spectator disconnected", conn.id);
    } else {
      console.warn("[risk] disconnect (spectator or unknown connection)");
    }
    this.bump();
    this.broadcastSnapshot();
    await this.scheduleNextAlarm();
  }

  async onAlarm() {
    if (!this.gameSession) return;
    const kind = this.nextAlarmKind;
    /** Always process any expired reconnect grace first, regardless of which
     * kind set the alarm; bot ticks come second. */
    const now = Date.now();
    const expired = this.gameSession.players
      .filter((p) => p.status === "disconnected" && (p.reconnectDeadlineMs ?? 0) <= now)
      .sort((a, b) => a.playerIndex - b.playerIndex);
    if (expired.length > 0) {
      let s = this.gameSession;
      for (const p of expired) {
        let next = markPlayerForfeitedAtPlayerIndex(s, p.playerIndex);
        next = applyForfeitEffects(next, p.playerIndex);
        s = next;
        console.warn("[risk] reconnect grace expired; forfeited", p.playerIndex);
      }
      this.gameSession = s;
      this.bump();
      this.broadcastSnapshot();
      this.dispatchSeatDossiers();
    }
    if (kind === "bot" && expired.length === 0) {
      await this.tickBotIfActive();
      return;
    }
    /** Either we processed reconnects (and may now have a bot turn or another
     * reconnect deadline) or the active player just became a bot. */
    await this.scheduleNextAlarm();
    /** If the alarm we just armed is a bot deadline that's already due (rare
     * but possible after expensive reconnect handling), proactively tick. */
    if (
      this.nextAlarmKind === "bot" &&
      this.nextAlarmDeadlineMs !== null &&
      this.nextAlarmDeadlineMs <= Date.now() + 50
    ) {
      await this.tickBotIfActive();
    }
  }

  onMessage(sender: Connection, message: WSMessage) {
    if (typeof message !== "string") return;
    const parsed = parseClientMessage(message);
    if (!parsed) return;

    if (parsed.type === "emote") {
      let playerIndex: number | null = null;
      let seatKey: string | null = null;
      if (this.gameSession) {
        const seat = this.gameSession.players.find(
          (p) =>
            p.connectionId === sender.id &&
            (p.status === "active" || p.status === "disconnected")
        );
        if (!seat) return;
        playerIndex = seat.playerIndex;
        seatKey = `seat:${seat.playerIndex}`;
      } else {
        const row = this.lobby.get(sender.id);
        if (!row) return;
        const rows = this.sortedLobby();
        const idx = rows.findIndex((r) => r.connectionId === sender.id);
        playerIndex = idx;
        seatKey = `lobby:${sender.id}`;
      }
      if (playerIndex == null || seatKey == null) return;
      const now = Date.now();
      if (!this.emoteLimiter.accept(seatKey, now)) {
        const rej: ServerToClientMessage = { type: "actionRejected", reason: "Emote rate limit — slow down." };
        sender.send(JSON.stringify(rej));
        return;
      }
      const broadcast: ServerToClientMessage = {
        type: "emoteBroadcast",
        playerIndex,
        emoteId: parsed.emoteId,
        atMs: now,
      };
      // Intentionally do NOT bump revision: emotes are ephemeral and never
      // change snapshot state.
      this.broadcast(JSON.stringify(broadcast));
      return;
    }

    if (parsed.type === "setLobbyGameSettings") {
      if (this.gameSession) return;
      if (sender.id !== this.hostConnectionId) {
        const rej: ServerToClientMessage = { type: "actionRejected", reason: "Only the host can change match settings." };
        sender.send(JSON.stringify(rej));
        return;
      }
      const merged = sanitizeLobbySettings(mergeGameLobbySettings(this.lobbyGameSettings, parsed.settings));
      this.lobbyGameSettings = merged;
      this.bump();
      this.broadcastSnapshot();
      return;
    }

    if (parsed.type === "addBot") {
      if (this.gameSession) return;
      if (sender.id !== this.hostConnectionId) {
        const rej: ServerToClientMessage = { type: "actionRejected", reason: "Only the host can add bots." };
        sender.send(JSON.stringify(rej));
        return;
      }
      if (this.lobby.size >= MAX_SEATS) {
        const rej: ServerToClientMessage = { type: "actionRejected", reason: "Lobby is full." };
        sender.send(JSON.stringify(rej));
        return;
      }
      const usedColors = new Set<number>();
      for (const row of this.lobby.values()) {
        if (row.profileApplied) usedColors.add(row.colorIndex);
      }
      let color = 0;
      for (let i = 0; i < 6; i++) {
        if (!usedColors.has(i)) {
          color = i;
          break;
        }
      }
      const callsign = BOT_CALLSIGN_POOL[this.nextBotCallsignIdx % BOT_CALLSIGN_POOL.length]!;
      this.nextBotCallsignIdx += 1;
      const botId = `bot:${crypto.randomUUID()}`;
      this.lobby.set(botId, {
        connectionId: botId,
        connectedAt: Date.now(),
        displayName: callsign,
        colorIndex: color,
        profileApplied: true,
        isBot: true,
        botDifficulty: parsed.difficulty,
      });
      this.bump();
      this.broadcastSnapshot();
      return;
    }

    if (parsed.type === "removeBot") {
      if (this.gameSession) return;
      if (sender.id !== this.hostConnectionId) {
        const rej: ServerToClientMessage = { type: "actionRejected", reason: "Only the host can remove bots." };
        sender.send(JSON.stringify(rej));
        return;
      }
      /** Identify the bot by seat index (its connectionId is synthetic so it
       *  can be safely re-derived from the sorted lobby ordering). */
      const rows = this.sortedLobby();
      const target = rows[parsed.playerIndex];
      if (!target || !target.isBot) {
        const rej: ServerToClientMessage = { type: "actionRejected", reason: "No bot at that seat." };
        sender.send(JSON.stringify(rej));
        return;
      }
      this.lobby.delete(target.connectionId);
      this.bump();
      this.broadcastSnapshot();
      return;
    }

    if (parsed.type === "setName" || parsed.type === "setLobbyProfile") {
      if (this.gameSession) return;
      const row = this.lobby.get(sender.id);
      if (!row) return;
      const cleaned = sanitizeName(parsed.name);
      const displayName = cleaned.length > 0 ? cleaned : "Recruit";
      const rows = this.sortedLobby();
      const seatIdx = rows.findIndex((r) => r.connectionId === sender.id);
      let color =
        parsed.type === "setLobbyProfile" && typeof parsed.colorIndex === "number"
          ? Math.floor(parsed.colorIndex)
          : seatIdx % 6;
      color = ((color % 6) + 6) % 6;
      for (const r of rows) {
        if (r.connectionId === sender.id) continue;
        if (!r.profileApplied) continue;
        if (r.colorIndex === color) {
          const rej: ServerToClientMessage = { type: "actionRejected", reason: "That color is taken." };
          sender.send(JSON.stringify(rej));
          return;
        }
      }
      row.displayName = displayName;
      row.colorIndex = color;
      row.profileApplied = true;
      this.bump();
      this.broadcastSnapshot();
      return;
    }

    if (parsed.type === "startGame") {
      if (this.gameSession) return;
      if (sender.id !== this.hostConnectionId) {
        console.warn("[risk] startGame denied: not host");
        return;
      }
      const rows = this.sortedLobby();
      const started = tryStartGame(this.name, sender.id, rows, this.lobbyGameSettings);
      if (!started.ok) {
        console.warn("[risk] startGame:", started.reason);
        const rej: ServerToClientMessage = { type: "actionRejected", reason: started.reason };
        sender.send(JSON.stringify(rej));
        return;
      }
      this.gameSession = started.session;
      this.lobby.clear();
      this.emoteLimiter.clear();
      this.lastDossierDigest.clear();
      this.botRng.clear();
      this.bump();
      this.broadcastSnapshot();
      for (const p of this.gameSession.players) {
        if (p.isBot) continue;
        if (!p.connectionId) continue;
        const conn = [...this.getConnections()].find((c) => c.id === p.connectionId);
        if (!conn) continue;
        const secret: ServerToClientMessage = {
          type: "seatSecret",
          resumeToken: p.resumeToken,
          playerIndex: p.playerIndex,
        };
        conn.send(JSON.stringify(secret));
      }
      this.dispatchSeatDossiers(true);
      void this.scheduleNextAlarm();
      return;
    }

    if (parsed.type === "returnToLobby") {
      if (!this.gameSession) return;
      if (sender.id !== this.gameSession.hostConnectionId) {
        console.warn("[risk] returnToLobby denied: not host");
        return;
      }
      const prior = this.gameSession.players;
      const nameByConn = new Map(prior.map((p) => [p.connectionId, p.displayName]));
      const colorByConn = new Map(prior.map((p) => [p.connectionId, p.colorIndex]));
      this.gameSession = null;
      this.lobby.clear();
      this.emoteLimiter.clear();
      this.lastDossierDigest.clear();
      this.botRng.clear();
      this.nextBotCallsignIdx = 0;
      let connectedAt = Date.now();
      for (const c of this.getConnections()) {
        const nm = nameByConn.get(c.id) ?? "";
        const ci = colorByConn.get(c.id);
        this.lobby.set(c.id, {
          connectionId: c.id,
          connectedAt: connectedAt++,
          displayName: typeof nm === "string" ? nm : "",
          colorIndex: typeof ci === "number" ? ((ci % 6) + 6) % 6 : 0,
          profileApplied: true,
        });
      }
      this.syncHostFromLobby();
      this.bump();
      this.broadcastSnapshot();
      void this.scheduleNextAlarm();
      return;
    }

    if (!this.gameSession) {
      if (parsed.type === "resumeSeat") {
        const rej: ServerToClientMessage = { type: "actionRejected", reason: "No match in progress." };
        sender.send(JSON.stringify(rej));
      }
      return;
    }

    if (parsed.type === "resumeSeat") {
      const result = resumeSeatByToken(this.gameSession, sender.id, parsed.resumeToken);
      if (!result.ok) {
        const rej: ServerToClientMessage = { type: "actionRejected", reason: result.reason };
        sender.send(JSON.stringify(rej));
        return;
      }
      this.gameSession = result.session;
      this.bump();
      this.broadcastSnapshot();
      this.dispatchSeatDossiers(true);
      void this.scheduleNextAlarm();
      return;
    }

    const result = applyGameMessage(this.gameSession, sender.id, parsed);
    if (!result.ok) {
      console.warn("[risk] rejected:", result.reason);
      const rej: ServerToClientMessage = { type: "actionRejected", reason: result.reason };
      sender.send(JSON.stringify(rej));
      return;
    }
    this.gameSession = result.session;
    this.bump();
    this.broadcastSnapshot();
    this.dispatchSeatDossiers();
    void this.scheduleNextAlarm();
  }
}

export default {
  async fetch(request, env) {
    return (await routePartykitRequest(request, env)) ?? new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;

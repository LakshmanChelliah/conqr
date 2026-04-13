import type * as Party from "partykit/server";
import {
  applyForfeitEffects,
  applyGameMessage,
  emptyTerritoryState,
  markPlayerForfeited,
  sessionToSnapshot,
  tryStartGame,
  type GameSession,
  type LobbyRow,
} from "./risk-engine";
import {
  DEFAULT_GAME_LOBBY_SETTINGS,
  mergeGameLobbySettings,
  type ClientToServerMessage,
  type GameLobbySettings,
  type PlayerPublic,
  type RoomSnapshot,
  type ServerToClientMessage,
} from "../src/types/game-room";

const MAX_NAME_LENGTH = 24;

function sanitizeLobbySettings(s: GameLobbySettings): GameLobbySettings {
  const clamp = (v: number, lo: number, hi: number) =>
    Math.min(hi, Math.max(lo, Math.floor(Number.isFinite(v) ? v : lo)));
  return {
    bonusSpinsEnabled: Boolean(s.bonusSpinsEnabled),
    territoriesPerSpinBonus: clamp(s.territoriesPerSpinBonus, 1, 10),
    startingArmiesPerPlayer: clamp(s.startingArmiesPerPlayer, 1, 99),
    setupPlacementsPerTurn: clamp(s.setupPlacementsPerTurn, 1, 10),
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
    return null;
  } catch {
    return null;
  }
}

export default class Server implements Party.Server {
  private revision = 0;
  /** Pre-game connections */
  private lobby = new Map<string, LobbyRow>();
  private hostConnectionId: string | null = null;
  private gameSession: GameSession | null = null;
  private lobbyGameSettings: GameLobbySettings = DEFAULT_GAME_LOBBY_SETTINGS;

  constructor(readonly room: Party.Room) {}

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
      const players: PlayerPublic[] = rows.map((r, i) => ({
        connectionId: r.connectionId,
        playerIndex: i,
        colorIndex: r.profileApplied ? r.colorIndex : i % 6,
        displayName: r.displayName.length > 0 ? r.displayName : "Recruit",
        connectedAt: r.connectedAt,
        status: "active",
        profileApplied: r.profileApplied,
      }));
      return {
        roomId: this.room.id,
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
    this.room.broadcast(JSON.stringify(msg));
  }

  onConnect(conn: Party.Connection) {
    if (!this.gameSession) {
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

  onClose(conn: Party.Connection) {
    if (!this.gameSession) {
      this.lobby.delete(conn.id);
      this.syncHostFromLobby();
      this.bump();
      this.broadcastSnapshot();
      return;
    }

    const victim = this.gameSession.players.find((p) => p.connectionId === conn.id);
    if (victim) {
      const s = markPlayerForfeited(this.gameSession, conn.id);
      this.gameSession = applyForfeitEffects(s, victim.playerIndex);
      console.warn("[risk] player disconnected; marked forfeited", victim.playerIndex);
    } else {
      console.warn("[risk] disconnect (spectator or unknown connection)");
    }
    this.bump();
    this.broadcastSnapshot();
  }

  onMessage(message: string, sender: Party.Connection) {
    const parsed = parseClientMessage(message);
    if (!parsed) return;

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
      const started = tryStartGame(this.room.id, sender.id, rows, this.lobbyGameSettings);
      if (!started.ok) {
        console.warn("[risk] startGame:", started.reason);
        const rej: ServerToClientMessage = { type: "actionRejected", reason: started.reason };
        sender.send(JSON.stringify(rej));
        return;
      }
      this.gameSession = started.session;
      this.lobby.clear();
      this.bump();
      this.broadcastSnapshot();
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
      let connectedAt = Date.now();
      for (const c of this.room.getConnections()) {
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
      return;
    }

    if (!this.gameSession) return;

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
  }
}

Server satisfies Party.Worker;

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import PartySocket from "partysocket";
import {
  type BotDifficulty,
  type EmoteId,
  type GameLobbySettings,
  type RoomSnapshot,
  type SeatDossier,
  type ServerToClientMessage,
} from "@/types/game-room";
import {
  clearResumeMeta,
  readResumeMeta,
  writeResumeMeta,
  type ResumeMeta,
} from "@/lib/game-room-session-storage";
import { normalizeColorIndex } from "@/lib/lobby-colors";

const ACTION_HINT_TIMEOUT_MS = 5000;

/** How many recent emote events the hook keeps in the ring buffer. */
const EMOTE_BUFFER_LIMIT = 24;

type ConnectionStatus = "connecting" | "open" | "closed" | "error";

/**
 * Each broadcast becomes one immutable event with a monotonic `key` consumers
 * can rely on for animations / deduplication.
 */
export type EmoteEvent = {
  key: number;
  playerIndex: number;
  emoteId: EmoteId;
  atMs: number;
};

export type UseGameSocket = {
  status: ConnectionStatus;
  error: string | null;
  snapshot: RoomSnapshot | null;
  myConnectionId: string | null;
  resumeMeta: ResumeMeta | null;
  actionHint: string | null;
  socketRef: React.RefObject<PartySocket | null>;
  /** Push an arbitrary toast/hint to the shared surface; e.g. for client-side validation. */
  pushHint: (reason: string) => void;
  sendLobbyProfile: (name: string, colorIndex: number) => void;
  sendStartGame: () => void;
  sendReturnToLobby: () => void;
  sendLobbyGameSettings: (partial: Partial<GameLobbySettings>) => void;
  /** Debounced send used by numeric lobby inputs; cancels itself when phase changes. */
  queueLobbyNumericSettings: (partial: Partial<GameLobbySettings>) => void;
  /** Ephemeral: ring buffer (latest-last) of recently received emote bursts. */
  emoteEvents: EmoteEvent[];
  sendEmote: (emoteId: EmoteId) => void;
  /** Most recent private payload (hand + mission) for the local seat. */
  dossier: SeatDossier | null;
  /** Trade a 3-card set from the local hand; server validates the set. */
  sendTradeCards: (cardIds: [string, string, string]) => void;
  /** Host-only: add a bot seat at the requested difficulty (lobby only). */
  sendAddBot: (difficulty: BotDifficulty) => void;
  /** Host-only: remove the bot at `playerIndex` (lobby only). */
  sendRemoveBot: (playerIndex: number) => void;
};

/**
 * Owns the PartyKit socket lifecycle, identity, snapshot, resume token, and
 * transient action-rejected toast surface for a single room.
 *
 * When `spectator` is true, the WebSocket includes `?spectator=1` so the
 * PartyKit server can skip lobby seat creation. The client suppresses
 * lobby-profile / Ready Up flows in the caller via the same flag.
 */
export function useGameSocket({
  host,
  roomId,
  spectator = false,
}: {
  host: string;
  roomId: string;
  spectator?: boolean;
}): UseGameSocket {
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [myConnectionId, setMyConnectionId] = useState<string | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [error, setError] = useState<string | null>(null);
  const [actionHint, setActionHint] = useState<string | null>(null);
  const [resumeMeta, setResumeMeta] = useState<ResumeMeta | null>(() =>
    spectator ? null : readResumeMeta(roomId)
  );
  const [emoteEvents, setEmoteEvents] = useState<EmoteEvent[]>([]);
  const [dossier, setDossier] = useState<SeatDossier | null>(null);

  const socketRef = useRef<PartySocket | null>(null);
  const snapshotRef = useRef<RoomSnapshot | null>(null);
  const resumeSentRef = useRef(false);
  const actionHintTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lobbySettingsDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const emoteKeyRef = useRef(0);

  const clearActionHintTimeout = useCallback(() => {
    if (actionHintTimeoutRef.current) {
      clearTimeout(actionHintTimeoutRef.current);
      actionHintTimeoutRef.current = null;
    }
  }, []);

  const pushHint = useCallback(
    (reason: string) => {
      if (!reason) return;
      clearActionHintTimeout();
      setActionHint(reason);
      actionHintTimeoutRef.current = setTimeout(() => {
        actionHintTimeoutRef.current = null;
        setActionHint(null);
      }, ACTION_HINT_TIMEOUT_MS);
    },
    [clearActionHintTimeout]
  );

  const sendLobbyProfile = useCallback((name: string, colorIndex: number) => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(
      JSON.stringify({
        type: "setLobbyProfile",
        name,
        colorIndex: normalizeColorIndex(colorIndex),
      })
    );
  }, []);

  const sendStartGame = useCallback(() => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({ type: "startGame" }));
  }, []);

  const sendReturnToLobby = useCallback(() => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({ type: "returnToLobby" }));
  }, []);

  const sendLobbyGameSettings = useCallback((partial: Partial<GameLobbySettings>) => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({ type: "setLobbyGameSettings", settings: partial }));
  }, []);

  const queueLobbyNumericSettings = useCallback(
    (partial: Partial<GameLobbySettings>) => {
      if (lobbySettingsDebounceRef.current) clearTimeout(lobbySettingsDebounceRef.current);
      lobbySettingsDebounceRef.current = setTimeout(() => {
        lobbySettingsDebounceRef.current = null;
        sendLobbyGameSettings(partial);
      }, 400);
    },
    [sendLobbyGameSettings]
  );

  const sendEmote = useCallback((emoteId: EmoteId) => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({ type: "emote", emoteId }));
  }, []);

  const sendTradeCards = useCallback((cardIds: [string, string, string]) => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({ type: "tradeCards", cardIds }));
  }, []);

  const sendAddBot = useCallback(
    (difficulty: BotDifficulty) => {
      const socket = socketRef.current;
      if (!socket || socket.readyState !== WebSocket.OPEN) {
        pushHint("Not connected — wait for Connected, then try again.");
        return;
      }
      const beforeCount = snapshotRef.current?.players.length ?? 0;
      socket.send(JSON.stringify({ type: "addBot", difficulty }));
      // Production PartyKit silently drops unknown messages when the worker is
      // behind the client. Surface that instead of a dead button.
      window.setTimeout(() => {
        const after = snapshotRef.current;
        if (!after || after.phase !== "lobby") return;
        if (after.players.length <= beforeCount) {
          pushHint("Bot was not added. The realtime server may need a redeploy (npx partykit deploy).");
        }
      }, 2000);
    },
    [pushHint]
  );

  const sendRemoveBot = useCallback((playerIndex: number) => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(JSON.stringify({ type: "removeBot", playerIndex }));
  }, []);

  // Cancel any pending settings debounce as soon as we leave lobby; otherwise
  // a stale lobby setting could land moments after the game starts.
  useEffect(() => {
    if (snapshot?.phase && snapshot.phase !== "lobby") {
      if (lobbySettingsDebounceRef.current) {
        clearTimeout(lobbySettingsDebounceRef.current);
        lobbySettingsDebounceRef.current = null;
      }
    }
  }, [snapshot?.phase]);

  // When the host returns everyone to lobby, drop the stored resume token —
  // the prior match is over.
  useEffect(() => {
    if (snapshot?.phase === "lobby") {
      clearResumeMeta(roomId);
      /* eslint-disable react-hooks/set-state-in-effect -- snapshot-driven resets */
      setResumeMeta(null);
      setDossier(null);
      /* eslint-enable react-hooks/set-state-in-effect */
    }
  }, [snapshot?.phase, roomId]);

  useEffect(() => {
    const socket = new PartySocket({
      host,
      room: roomId,
      ...(spectator ? { query: { spectator: "1" } } : {}),
    });
    socketRef.current = socket;

    const onOpen = () => setStatus("open");
    const onClose = () => setStatus("closed");
    const onError = () => {
      setStatus("error");
      setError("Connection lost. Check PartyKit is running.");
    };

    const onMessage = (ev: MessageEvent) => {
      try {
        const data = JSON.parse(String(ev.data)) as ServerToClientMessage | Record<string, unknown>;
        if (data?.type === "seatSecret") {
          // Spectators never own a seat — ignore any accidental seatSecret and
          // do not hydrate identity from a prior tab's resume token.
          if (spectator) return;
          const token = (data as { resumeToken?: unknown }).resumeToken;
          const playerIndex = (data as { playerIndex?: unknown }).playerIndex;
          if (
            typeof token === "string" &&
            token.length > 0 &&
            typeof playerIndex === "number" &&
            Number.isFinite(playerIndex)
          ) {
            const meta: ResumeMeta = { token, playerIndex: Math.floor(playerIndex) };
            writeResumeMeta(roomId, meta);
            setResumeMeta(meta);
          }
          return;
        }
        if (data?.type === "assignedId" && typeof (data as { connectionId?: string }).connectionId === "string") {
          setMyConnectionId((data as { connectionId: string }).connectionId);
          return;
        }
        if (data?.type === "actionRejected" && typeof (data as { reason?: string }).reason === "string") {
          pushHint((data as { reason: string }).reason);
          return;
        }
        if (data?.type === "seatDossier") {
          const raw = (data as { dossier?: unknown }).dossier;
          if (raw && typeof raw === "object") {
            setDossier(raw as SeatDossier);
          }
          return;
        }
        if (data?.type === "emoteBroadcast") {
          const playerIndex = (data as { playerIndex?: unknown }).playerIndex;
          const emoteId = (data as { emoteId?: unknown }).emoteId;
          const atMs = (data as { atMs?: unknown }).atMs;
          if (
            typeof playerIndex === "number" &&
            Number.isFinite(playerIndex) &&
            typeof emoteId === "string" &&
            typeof atMs === "number" &&
            Number.isFinite(atMs)
          ) {
            emoteKeyRef.current += 1;
            const evt: EmoteEvent = {
              key: emoteKeyRef.current,
              playerIndex: Math.floor(playerIndex),
              emoteId: emoteId as EmoteId,
              atMs,
            };
            setEmoteEvents((prev) => {
              const next = prev.length >= EMOTE_BUFFER_LIMIT ? prev.slice(-EMOTE_BUFFER_LIMIT + 1) : prev;
              return [...next, evt];
            });
          }
          return;
        }
        if (data?.type === "snapshot" && (data as { snapshot?: RoomSnapshot }).snapshot) {
          const next = (data as { snapshot: RoomSnapshot }).snapshot;
          snapshotRef.current = next;
          setSnapshot(next);
        }
      } catch {
        /* ignore malformed payloads */
      }
    };

    socket.addEventListener("open", onOpen);
    socket.addEventListener("close", onClose);
    socket.addEventListener("error", onError);
    socket.addEventListener("message", onMessage);

    return () => {
      resumeSentRef.current = false;
      socket.removeEventListener("open", onOpen);
      socket.removeEventListener("close", onClose);
      socket.removeEventListener("error", onError);
      socket.removeEventListener("message", onMessage);
      socket.close();
      socketRef.current = null;
    };
  }, [host, roomId, pushHint, spectator]);

  // Auto-resume the seat as soon as the socket is open and we have a token,
  // unless the server already attached us to an active seat by connection id.
  // Spectators never resume — the URL flag is an explicit "watch only" intent.
  useEffect(() => {
    if (spectator) return;
    if (status !== "open" || !resumeMeta?.token) return;
    if (!snapshot || snapshot.phase === "lobby") return;
    if (resumeSentRef.current) return;
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    if (myConnectionId) {
      const row = snapshot.players.find((p) => p.connectionId === myConnectionId);
      if (row?.status === "active") {
        resumeSentRef.current = true;
        return;
      }
    }
    socket.send(JSON.stringify({ type: "resumeSeat", resumeToken: resumeMeta.token }));
    resumeSentRef.current = true;
  }, [status, resumeMeta, snapshot, myConnectionId, spectator]);

  // Final cleanup safety net for the action-hint timer; the socket effect cleans
  // its own subscriptions but the toast timer outlives a remount.
  useEffect(() => {
    return () => {
      clearActionHintTimeout();
      if (lobbySettingsDebounceRef.current) {
        clearTimeout(lobbySettingsDebounceRef.current);
        lobbySettingsDebounceRef.current = null;
      }
    };
  }, [clearActionHintTimeout]);

  return {
    status,
    error,
    snapshot,
    myConnectionId,
    resumeMeta,
    actionHint,
    socketRef,
    pushHint,
    sendLobbyProfile,
    sendStartGame,
    sendReturnToLobby,
    sendLobbyGameSettings,
    queueLobbyNumericSettings,
    emoteEvents,
    sendEmote,
    dossier,
    sendTradeCards,
    sendAddBot,
    sendRemoveBot,
  };
}

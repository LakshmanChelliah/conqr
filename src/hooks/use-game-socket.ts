"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import PartySocket from "partysocket";
import {
  type GameLobbySettings,
  type RoomSnapshot,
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

type ConnectionStatus = "connecting" | "open" | "closed" | "error";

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
};

/**
 * Owns the PartyKit socket lifecycle, identity, snapshot, resume token, and
 * transient action-rejected toast surface for a single room.
 */
export function useGameSocket({
  host,
  roomId,
}: {
  host: string;
  roomId: string;
}): UseGameSocket {
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [myConnectionId, setMyConnectionId] = useState<string | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [error, setError] = useState<string | null>(null);
  const [actionHint, setActionHint] = useState<string | null>(null);
  const [resumeMeta, setResumeMeta] = useState<ResumeMeta | null>(() => readResumeMeta(roomId));

  const socketRef = useRef<PartySocket | null>(null);
  const resumeSentRef = useRef(false);
  const actionHintTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lobbySettingsDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      /* eslint-disable-next-line react-hooks/set-state-in-effect -- snapshot-driven reset */
      setResumeMeta(null);
    }
  }, [snapshot?.phase, roomId]);

  useEffect(() => {
    const socket = new PartySocket({ host, room: roomId });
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
        if (data?.type === "snapshot" && (data as { snapshot?: RoomSnapshot }).snapshot) {
          setSnapshot((data as { snapshot: RoomSnapshot }).snapshot);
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
  }, [host, roomId, pushHint]);

  // Auto-resume the seat as soon as the socket is open and we have a token,
  // unless the server already attached us to an active seat by connection id.
  useEffect(() => {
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
  }, [status, resumeMeta, snapshot, myConnectionId]);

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
  };
}

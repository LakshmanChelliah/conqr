"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import PartySocket from "partysocket";
import { motion, useReducedMotion } from "framer-motion";
import {
  Ban,
  Check,
  ChevronDown,
  CircleSlash,
  Copy,
  Eye,
  Hash,
  Loader2,
  Play,
  Radio,
  Settings2,
  Shield,
  Sparkles,
  Trophy,
  Zap,
  User,
  Users,
  WifiOff,
} from "lucide-react";
import ConfettiExplosion from "react-confetti-explosion";
import { GameBattleView } from "@/components/game-battle-view";
import { copyTextToClipboard } from "@/lib/copy-to-clipboard";
import { GAME_OVER_MODAL_BUFFER_MS, combatDiceFeedbackDelayMs } from "@/lib/combat-dice-timing";
import {
  PLAYER_COLOR_LABELS,
  PLAYER_TERRITORY_FILLS,
  PLAYER_UI_SWATCHES,
} from "@/lib/player-colors";
import {
  DEFAULT_GAME_LOBBY_SETTINGS,
  type GameLobbySettings,
  type GamePhase,
  type PlayerPublic,
  type RoomSnapshot,
  type ServerToClientMessage,
} from "@/types/game-room";

/** Shared lobby card chrome (dashboard widgets) */
const LOBBY_WIDGET =
  "min-w-0 rounded-2xl border border-white/10 bg-slate-900/50 p-5 shadow-lg shadow-black/15 backdrop-blur-md md:p-6";
const LOBBY_WIDGET_SESSION =
  "relative min-w-0 overflow-hidden rounded-2xl border border-cyan-500/15 bg-gradient-to-br from-slate-900/95 via-slate-950/98 to-slate-900/90 p-6 shadow-[0_0_56px_-22px_rgba(34,211,238,0.22)] backdrop-blur-md md:p-8";

function roomHeaderCopy(phase: GamePhase | undefined): { kicker: string; title: string; subtitle: string } {
  if (!phase || phase === "lobby") {
    return {
      kicker: "Staging area",
      title: "Operations room",
      subtitle:
        "Set your seat when you join, then share the link from the session bar. The host starts when everyone is ready.",
    };
  }
  if (phase === "ended") {
    return {
      kicker: "After action",
      title: "Debrief",
      subtitle: "Review standings or have the host return everyone to the staging area.",
    };
  }
  if (phase === "playing") {
    return {
      kicker: "Live theater",
      title: "Tactical operations",
      subtitle:
        "Reinforce, attack, and fortify on the map. Turn order is enforced: only the active commander may act.",
    };
  }
  if (phase === "setupDeploy") {
    return {
      kicker: "Deployment",
      title: "Placing Troops",
      subtitle: "",
    };
  }
  return {
    kicker: "Deployment",
    title: "Setup: place armies",
    subtitle: "",
  };
}

const CALLSIGN_STORAGE_KEY = "conqr.callsign";
const LOBBY_COLOR_STORAGE_KEY = "conqr.lobbyColor";
const MAX_CALLSIGN = 24;

type ResumeMeta = { token: string; playerIndex: number };

function resumeMetaStorageKey(roomId: string) {
  return `conqr.resumeMeta.${roomId}`;
}

function readResumeMeta(roomId: string): ResumeMeta | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(resumeMetaStorageKey(roomId));
    if (!raw) return null;
    const data = JSON.parse(raw) as unknown;
    if (!data || typeof data !== "object") return null;
    const token = (data as { token?: unknown }).token;
    const playerIndex = (data as { playerIndex?: unknown }).playerIndex;
    if (typeof token !== "string" || token.length === 0) return null;
    if (typeof playerIndex !== "number" || !Number.isFinite(playerIndex)) return null;
    return { token, playerIndex: Math.floor(playerIndex) };
  } catch {
    return null;
  }
}

function writeResumeMeta(roomId: string, meta: ResumeMeta) {
  try {
    window.localStorage.setItem(resumeMetaStorageKey(roomId), JSON.stringify(meta));
  } catch {
    /* ignore */
  }
}

function clearResumeMeta(roomId: string) {
  try {
    window.localStorage.removeItem(resumeMetaStorageKey(roomId));
  } catch {
    /* ignore */
  }
}

/** Resolve current player row; during reconnect `connectionId` on the seat is empty until resume succeeds. */
function resolveMySeat(
  players: PlayerPublic[],
  phase: GamePhase,
  myConnectionId: string | null,
  resumePlayerIndex: number | null
): PlayerPublic | undefined {
  if (phase === "lobby") {
    return myConnectionId ? players.find((p) => p.connectionId === myConnectionId) : undefined;
  }
  if (myConnectionId) {
    const byConn = players.find((p) => p.connectionId === myConnectionId);
    if (byConn) return byConn;
  }
  if (resumePlayerIndex !== null) {
    return players.find((p) => p.playerIndex === resumePlayerIndex);
  }
  return undefined;
}

function ReconnectGraceBanner({ players }: { players: PlayerPublic[] }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const disconnected = players.filter(
    (p) => p.status === "disconnected" && p.reconnectDeadlineMs !== undefined
  );
  if (disconnected.length === 0) return null;
  return (
    <div
      role="status"
      className="rounded-xl border border-sky-500/35 bg-sky-950/45 px-4 py-3 text-sm text-sky-100 shadow-lg backdrop-blur-sm md:text-sm"
    >
      <div className="flex items-start gap-2">
        <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-sky-50">Player reconnecting</p>
          <ul className="mt-1.5 list-inside list-disc space-y-1 text-sky-200/95">
            {disconnected.map((p) => {
              const sec = Math.max(0, Math.ceil(((p.reconnectDeadlineMs ?? 0) - now) / 1000));
              const name = p.displayName.trim() || `Player ${p.playerIndex + 1}`;
              return (
                <li key={p.playerIndex}>
                  {name}, {sec}s left to rejoin
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}

/** Six seats: matches `PLAYER_TERRITORY_FILLS` / hue-wheel order in `player-colors.ts`. */
const PLAYER_ACCENT = [
  "border-red-500/35 bg-red-500/5 text-red-100 shadow-[inset_0_0_0_1px_rgba(239,68,68,0.12)]",
  "border-amber-500/35 bg-amber-500/5 text-amber-100 shadow-[inset_0_0_0_1px_rgba(234,179,8,0.12)]",
  "border-emerald-500/35 bg-emerald-500/5 text-emerald-100 shadow-[inset_0_0_0_1px_rgba(34,197,94,0.12)]",
  "border-violet-500/35 bg-violet-500/5 text-violet-100 shadow-[inset_0_0_0_1px_rgba(139,92,246,0.12)]",
  "border-blue-500/35 bg-blue-500/5 text-blue-100 shadow-[inset_0_0_0_1px_rgba(59,130,246,0.12)]",
  "border-fuchsia-500/35 bg-fuchsia-500/5 text-fuchsia-100 shadow-[inset_0_0_0_1px_rgba(217,70,239,0.12)]",
];

function getPartyHost(): string | null {
  const h = process.env.NEXT_PUBLIC_PARTYKIT_HOST?.trim();
  return h && h.length > 0 ? h : null;
}

function readStoredCallsign(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(CALLSIGN_STORAGE_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

function writeStoredCallsign(name: string) {
  try {
    window.localStorage.setItem(CALLSIGN_STORAGE_KEY, name);
  } catch {
    /* ignore */
  }
}

function readStoredLobbyColor(): number | null {
  if (typeof window === "undefined") return null;
  try {
    const v = window.localStorage.getItem(LOBBY_COLOR_STORAGE_KEY);
    if (v === null) return null;
    const n = parseInt(v, 10);
    if (Number.isFinite(n) && n >= 0 && n <= 5) return n;
  } catch {
    /* ignore */
  }
  return null;
}

function writeStoredLobbyColor(index: number) {
  try {
    window.localStorage.setItem(LOBBY_COLOR_STORAGE_KEY, String(((index % 6) + 6) % 6));
  } catch {
    /* ignore */
  }
}

function MissingHost() {
  return (
    <div className="rounded-xl border border-red-500/30 bg-red-950/40 p-6 text-base text-red-200 backdrop-blur-md md:text-sm">
      Set <code className="font-mono text-red-100">NEXT_PUBLIC_PARTYKIT_HOST</code> in{" "}
      <code className="font-mono text-red-100">.env.local</code> (see{" "}
      <code className="font-mono text-red-100">.env.example</code>).
    </div>
  );
}

function shortRoomCode(roomId: string): string {
  const cleaned = roomId.replace(/-/g, "");
  return cleaned.slice(0, 8).toUpperCase();
}

/** Color indices 0–5 already committed by other players who finished lobby setup. */
function lobbyTakenColorIndices(snapshot: RoomSnapshot | null, selfConnectionId: string | null): Set<number> {
  const taken = new Set<number>();
  if (!snapshot || snapshot.phase !== "lobby" || !selfConnectionId) return taken;
  for (const p of snapshot.players) {
    if (p.connectionId === selfConnectionId) continue;
    if (!p.profileApplied) continue;
    taken.add(((p.colorIndex % 6) + 6) % 6);
  }
  return taken;
}

function firstFreeLobbyColor(taken: ReadonlySet<number>): number {
  for (let i = 0; i < 6; i++) {
    if (!taken.has(i)) return i;
  }
  return 0;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function GameRoomInner({ roomId, host }: { roomId: string; host: string }) {
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [myConnectionId, setMyConnectionId] = useState<string | null>(null);
  const [status, setStatus] = useState<"connecting" | "open" | "closed" | "error">("connecting");
  const [error, setError] = useState<string | null>(null);
  const [callsignDraft, setCallsignDraft] = useState(() => readStoredCallsign());
  const [colorDraft, setColorDraft] = useState(0);
  const [copyDone, setCopyDone] = useState(false);
  const [actionHint, setActionHint] = useState<string | null>(null);
  const [eliminatedOverlayDismissed, setEliminatedOverlayDismissed] = useState(false);
  const [gameOverOverlayDismissed, setGameOverOverlayDismissed] = useState(false);
  const [gameOverRevealAllowed, setGameOverRevealAllowed] = useState(false);
  const [lobbySettingsDraft, setLobbySettingsDraft] = useState<GameLobbySettings>(DEFAULT_GAME_LOBBY_SETTINGS);
  const prefersReducedMotion = useReducedMotion();
  const socketRef = useRef<PartySocket | null>(null);
  const resumeSentRef = useRef(false);
  const lobbyColorHydrated = useRef(false);
  const lobbySettingsDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [resumeMeta, setResumeMeta] = useState<ResumeMeta | null>(() => readResumeMeta(roomId));
  /** Desktop: keep match settings expanded for dashboard scan; mobile stays user-controlled */
  const [matchSettingsPanelOpen, setMatchSettingsPanelOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => {
      setMatchSettingsPanelOpen(mq.matches);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (snapshot?.phase !== "lobby" || typeof window === "undefined") return;
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- sync match settings panel with viewport when entering lobby */
    setMatchSettingsPanelOpen(window.matchMedia("(min-width: 1024px)").matches);
  }, [snapshot?.phase]);

  useEffect(() => {
    if (snapshot?.phase === "lobby") {
      clearResumeMeta(roomId);
      /* Sync stored token when host returns everyone to staging */
      /* eslint-disable-next-line react-hooks/set-state-in-effect -- snapshot-driven reset */
      setResumeMeta(null);
    }
  }, [snapshot?.phase, roomId]);

  const sendLobbyProfile = useCallback((name: string, colorIndex: number) => {
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    socket.send(
      JSON.stringify({
        type: "setLobbyProfile",
        name,
        colorIndex: ((colorIndex % 6) + 6) % 6,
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

  useEffect(() => {
    if (snapshot?.phase === "lobby") {
      /* eslint-disable react-hooks/set-state-in-effect -- reset overlays when re-entering lobby */
      setEliminatedOverlayDismissed(false);
      setGameOverOverlayDismissed(false);
      /* eslint-enable react-hooks/set-state-in-effect */
    }
  }, [snapshot?.phase]);

  useEffect(() => {
    if (snapshot?.phase === "lobby" && snapshot.lobbyGameSettings) {
      // Mirror authoritative PartyKit snapshot (host echo + other clients).
      // eslint-disable-next-line react-hooks/set-state-in-effect -- external snapshot sync
      setLobbySettingsDraft(snapshot.lobbyGameSettings);
    }
  }, [snapshot?.phase, snapshot?.revision, snapshot?.lobbyGameSettings]);

  useEffect(() => {
    return () => {
      if (lobbySettingsDebounceRef.current) clearTimeout(lobbySettingsDebounceRef.current);
    };
  }, []);

  useEffect(() => {
    const socket = new PartySocket({
      host,
      room: roomId,
    });
    socketRef.current = socket;

    const onOpen = () => {
      setStatus("open");
    };
    const onClose = () => {
      setStatus("closed");
    };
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
          if (typeof token === "string" && token.length > 0 && typeof playerIndex === "number" && Number.isFinite(playerIndex)) {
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
          const reason = (data as { reason: string }).reason;
          setActionHint(reason);
          window.setTimeout(() => setActionHint(null), 5000);
          return;
        }
        if (data?.type === "snapshot" && (data as { snapshot?: RoomSnapshot }).snapshot) {
          setSnapshot((data as { snapshot: RoomSnapshot }).snapshot);
        }
      } catch {
        /* ignore */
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
  }, [host, roomId]);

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

  const mySeat = useMemo(() => {
    if (!snapshot) return undefined;
    return resolveMySeat(
      snapshot.players,
      snapshot.phase,
      myConnectionId,
      resumeMeta?.playerIndex ?? null
    );
  }, [snapshot, myConnectionId, resumeMeta?.playerIndex]);

  useEffect(() => {
    if (snapshot?.phase !== "lobby") {
      lobbyColorHydrated.current = false;
    }
  }, [snapshot?.phase]);

  /** Lobby: sync color from server when confirmed; otherwise default once from storage or seat. */
  useEffect(() => {
    if (snapshot?.phase !== "lobby" || !myConnectionId || !snapshot) return;
    const me = snapshot.players.find((p) => p.connectionId === myConnectionId);
    if (!me) return;
    /* eslint-disable react-hooks/set-state-in-effect -- sync draft from snapshot / storage */
    if (me.profileApplied) {
      setColorDraft(me.colorIndex);
      return;
    }
    if (lobbyColorHydrated.current) return;
    lobbyColorHydrated.current = true;
    const stored = readStoredLobbyColor();
    const taken = lobbyTakenColorIndices(snapshot, myConnectionId);
    let pick = stored !== null ? stored : me.playerIndex % 6;
    pick = ((pick % 6) + 6) % 6;
    if (taken.has(pick)) {
      pick = firstFreeLobbyColor(taken);
      writeStoredLobbyColor(pick);
    }
    setColorDraft(pick);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [snapshot, myConnectionId]);

  /* eslint-disable react-hooks/set-state-in-effect -- game-over overlay timing tied to phase */
  useEffect(() => {
    if (snapshot?.phase !== "ended") {
      setGameOverOverlayDismissed(false);
      setGameOverRevealAllowed(false);
    }
  }, [snapshot?.phase]);

  useEffect(() => {
    if (snapshot?.phase !== "ended") {
      return;
    }

    const lc = snapshot.lastCombat;
    const hasDice = Boolean(lc && lc.attackerRolls.length > 0);
    const delayMs = hasDice
      ? combatDiceFeedbackDelayMs(lc!, prefersReducedMotion ?? null) + GAME_OVER_MODAL_BUFFER_MS
      : prefersReducedMotion
        ? 300
        : 900;

    setGameOverRevealAllowed(false);
    const t = window.setTimeout(() => setGameOverRevealAllowed(true), delayMs);
    return () => window.clearTimeout(t);
  }, [snapshot?.phase, snapshot?.revision, snapshot?.lastCombat, prefersReducedMotion]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const applyCallsign = () => {
    const trimmed = callsignDraft.trim().slice(0, MAX_CALLSIGN);
    writeStoredCallsign(trimmed);
    writeStoredLobbyColor(colorDraft);
    sendLobbyProfile(trimmed.length > 0 ? trimmed : "", colorDraft);
  };

  const copyInvite = () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    void (async () => {
      const ok = await copyTextToClipboard(url);
      if (ok) {
        setCopyDone(true);
        window.setTimeout(() => setCopyDone(false), 2000);
      }
    })();
  };

  const playerCount = snapshot?.players.length ?? 0;
  const isLobby = snapshot?.phase === "lobby";
  const showEliminatedModal =
    Boolean(snapshot && snapshot.phase === "playing" && mySeat?.status === "eliminated") &&
    !eliminatedOverlayDismissed;
  const showGameOverModal =
    Boolean(snapshot && snapshot.phase === "ended") &&
    gameOverRevealAllowed &&
    !gameOverOverlayDismissed;
  const isHost = snapshot
    ? isLobby
      ? Boolean(myConnectionId && snapshot.hostConnectionId === myConnectionId)
      : Boolean(mySeat && mySeat.playerIndex === 0)
    : false;
  const viewerWonTheMatch =
    snapshot?.phase === "ended" &&
    typeof snapshot.winnerIndex === "number" &&
    mySeat !== undefined &&
    mySeat.playerIndex === snapshot.winnerIndex;
  const winnerDisplayName =
    snapshot?.phase === "ended" && typeof snapshot.winnerIndex === "number"
      ? snapshot.players[snapshot.winnerIndex]?.displayName?.trim() || `Player ${snapshot.winnerIndex + 1}`
      : null;

  const displayLobbySettings: GameLobbySettings = isHost
    ? lobbySettingsDraft
    : (snapshot?.lobbyGameSettings ?? DEFAULT_GAME_LOBBY_SETTINGS);

  const header = roomHeaderCopy(snapshot?.phase);

  const myLobbyRow =
    snapshot && myConnectionId
      ? snapshot.players.find((p) => p.connectionId === myConnectionId)
      : undefined;
  const lobbyTakenColors = useMemo(
    () => lobbyTakenColorIndices(snapshot ?? null, myConnectionId),
    [snapshot, myConnectionId]
  );

  useEffect(() => {
    if (snapshot?.phase !== "lobby" || !myConnectionId) return;
    const me = snapshot.players.find((p) => p.connectionId === myConnectionId);
    if (!me || me.profileApplied) return;
    const d = ((colorDraft % 6) + 6) % 6;
    if (!lobbyTakenColors.has(d)) return;
    const next = firstFreeLobbyColor(lobbyTakenColors);
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- avoid Ready Up while draft matches a taken color */
    setColorDraft(next);
    writeStoredLobbyColor(next);
  }, [snapshot, myConnectionId, colorDraft, lobbyTakenColors]);

  const needsLobbySetupModal = Boolean(
    isLobby &&
      snapshot &&
      status === "open" &&
      myConnectionId &&
      (!myLobbyRow || !myLobbyRow.profileApplied)
  );

  return (
    <div className="flex flex-col gap-8">
      <header
        className={
          isLobby
            ? "rounded-2xl border border-white/[0.06] bg-gradient-to-b from-slate-900/50 to-transparent px-4 pb-8 pt-1 md:px-6 md:pb-8 md:pt-1"
            : "rounded-2xl border border-cyan-500/10 bg-gradient-to-br from-slate-900/60 via-slate-950/40 to-transparent px-4 py-6 md:px-6 md:py-8"
        }
      >
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm font-medium text-cyan-400/90 transition hover:text-cyan-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500/50 md:min-h-10 md:text-sm"
        >
          <span aria-hidden className="text-lg leading-none text-cyan-500/80">
            ←
          </span>
          Command center
        </Link>
        <p className="mt-5 font-mono text-[10px] uppercase tracking-[0.35em] text-slate-500 md:mt-6">{header.kicker}</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-50 md:text-4xl">{header.title}</h1>
        {header.subtitle ? (
          <p className="mt-3 max-w-xl text-pretty text-base leading-relaxed text-slate-400 md:text-sm">{header.subtitle}</p>
        ) : null}
      </header>

      <div className={`flex flex-col ${isLobby ? "gap-0" : "gap-6"}`}>
      {actionHint && (
        <div
          role="status"
          className={`rounded-xl border border-amber-500/35 bg-amber-950/55 px-4 py-3 text-sm text-amber-100 shadow-lg shadow-amber-950/20 backdrop-blur-sm md:text-sm ${
            isLobby ? "w-full" : ""
          }`}
        >
          {actionHint}
        </div>
      )}

      {snapshot && !isLobby && (
        <div className="relative mx-auto w-full max-w-[min(100%,80rem)] flex flex-col gap-4">
          <ReconnectGraceBanner players={snapshot.players} />
          <GameBattleView
            snapshot={snapshot}
            myConnectionId={myConnectionId}
            pendingResumePlayerIndex={resumeMeta?.playerIndex ?? null}
            socketRef={socketRef}
            suppressDiceOverlay={snapshot.phase === "ended" && gameOverRevealAllowed}
          />

          {showEliminatedModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
              role="dialog"
              aria-modal="true"
              aria-labelledby="eliminated-title"
            >
              <div className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-slate-950/95 p-6 shadow-[0_0_40px_-10px_rgba(251,113,133,0.35)]">
                <p id="eliminated-title" className="text-xl font-semibold text-rose-100 md:text-lg">
                  Territory lost. You are eliminated
                </p>
                <p className="mt-3 text-base leading-relaxed text-slate-400 md:text-sm">
                  You no longer control any regions. Your map actions are locked, but you can keep watching the
                  remaining commanders until the match concludes.
                </p>
                <button
                  type="button"
                  onClick={() => setEliminatedOverlayDismissed(true)}
                  className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-600/50 bg-slate-900/80 px-5 text-base font-semibold text-slate-100 transition hover:bg-slate-800/90 md:min-h-11 md:text-sm"
                >
                  <Eye className="h-5 w-5 shrink-0 text-cyan-400 md:h-4 md:w-4" aria-hidden />
                  Spectate
                </button>
              </div>
            </div>
          )}

          {showGameOverModal && (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
              role="dialog"
              aria-modal="true"
              aria-labelledby="gameover-title"
            >
              {viewerWonTheMatch && (
                  <ConfettiExplosion
                    key={`winner-confetti-${snapshot.revision}`}
                    zIndex={70}
                    particleCount={140}
                    force={0.62}
                    duration={2800}
                    width={1600}
                    particleSize={11}
                    colors={["#22d3ee", "#fbbf24", "#a78bfa", "#34d399", "#f472b6", "#fde047"]}
                  />
                )}
              <div
                className={`relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-slate-950/95 p-6 ${
                  viewerWonTheMatch
                    ? "border border-cyan-500/30 shadow-[0_0_50px_-12px_rgba(34,211,238,0.25)]"
                    : "border border-slate-600/35 shadow-[0_0_40px_-16px_rgba(0,0,0,0.55)]"
                }`}
              >
                <div className="relative flex flex-col">
                  <div className="flex items-start gap-3">
                    {viewerWonTheMatch ? (
                      <Trophy className="mt-0.5 h-6 w-6 shrink-0 text-amber-400" aria-hidden />
                    ) : (
                      <CircleSlash className="mt-0.5 h-6 w-6 shrink-0 text-slate-500" aria-hidden />
                    )}
                    <div className="min-w-0 flex-1">
                      <p id="gameover-title" className="text-xl font-semibold text-slate-100 md:text-lg">
                        {viewerWonTheMatch ? "Mission complete" : "Game over"}
                      </p>
                      <p className="mt-1 text-base text-slate-400 md:text-sm">
                        {winnerDisplayName
                          ? `${winnerDisplayName} wins. Final standings for this room are below.`
                          : "The match ended with no winner. Final standings for this room are below."}
                      </p>
                    </div>
                  </div>
                  <ol className="mt-5 flex flex-col gap-2">
                    {(snapshot.standings?.length ? snapshot.standings : []).map((row) => (
                      <li
                        key={`${row.rank}-${row.playerIndex}`}
                        className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-900/60 px-4 py-3 md:min-h-11"
                      >
                        <span className="font-mono text-base text-slate-400 md:text-sm">#{row.rank}</span>
                        <span className="min-w-0 flex-1 truncate text-base font-medium text-slate-100 md:text-sm">
                          {row.displayName}
                        </span>
                      </li>
                    ))}
                  </ol>
                  {(!snapshot.standings || snapshot.standings.length === 0) && (
                    <p className="mt-4 text-base text-slate-500 md:text-sm">No standings available.</p>
                  )}
                  <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    {isHost ? (
                      <button
                        type="button"
                        onClick={sendReturnToLobby}
                        disabled={status !== "open"}
                        className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-emerald-500/45 bg-emerald-500/15 px-5 text-base font-semibold text-emerald-100 transition hover:bg-emerald-500/25 disabled:opacity-40 md:min-h-11 md:text-sm sm:w-auto"
                      >
                        Play again
                      </button>
                    ) : (
                      <p className="text-base text-slate-500 md:text-sm">Waiting for host to return to lobby…</p>
                    )}
                    <button
                      type="button"
                      onClick={() => setGameOverOverlayDismissed(true)}
                      className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-white/15 bg-white/5 px-5 text-base font-medium text-slate-200 transition hover:bg-white/10 md:min-h-11 md:text-sm sm:w-auto"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {snapshot && isLobby && (
      <>
      {needsLobbySetupModal ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-950/92 backdrop-blur-md sm:p-6">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="lobby-setup-title"
            className="w-full max-w-md rounded-2xl border border-cyan-500/25 bg-gradient-to-b from-slate-900/98 to-slate-950 p-6 shadow-2xl shadow-black/50 sm:rounded-2xl sm:p-7"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-500/25 bg-cyan-500/10 text-cyan-300">
                <User className="h-5 w-5" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <p id="lobby-setup-title" className="text-lg font-semibold tracking-tight text-slate-50">
                  Set up your seat
                </p>
                <p className="mt-1 text-sm leading-relaxed text-slate-400">
                  Choose a callsign and tactical color, then tap Ready Up. Invite friends from the Session panel on the
                  main lobby.
                </p>
              </div>
            </div>

            {!myLobbyRow ? (
              <div className="mt-6 flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-slate-950/50 py-8 text-sm text-slate-400">
                <Loader2 className="h-5 w-5 shrink-0 animate-spin text-cyan-500/70" aria-hidden />
                Taking your place at the table…
              </div>
            ) : (
              <div className="mt-7 flex flex-col gap-0">
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <label htmlFor="lobby-setup-callsign" className="text-sm font-medium text-slate-200">
                      Callsign
                    </label>
                    <span className="tabular-nums font-mono text-[11px] text-slate-500" aria-live="polite">
                      {callsignDraft.length}/{MAX_CALLSIGN}
                    </span>
                  </div>
                  <input
                    id="lobby-setup-callsign"
                    type="text"
                    maxLength={MAX_CALLSIGN}
                    autoComplete="off"
                    autoFocus
                    value={callsignDraft}
                    onChange={(e) => setCallsignDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") applyCallsign();
                    }}
                    placeholder="e.g. Frostline"
                    disabled={status !== "open"}
                    className="mt-2.5 h-12 w-full rounded-xl border border-white/12 bg-slate-950/90 px-3.5 text-[15px] leading-none text-slate-100 placeholder:text-slate-600 focus:border-cyan-500/50 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
                  />
                </div>

                <fieldset className="mt-6 min-w-0 border-0 p-0">
                  <legend className="text-sm font-medium text-slate-200">Tactical color</legend>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Six distinct colors on the map. Slots already taken by someone who tapped Ready Up are locked.
                  </p>
                  <div
                    className="mt-3.5 grid grid-cols-3 gap-2 sm:grid-cols-6 sm:gap-2.5"
                    role="group"
                    aria-label="Tactical color"
                  >
                    {PLAYER_UI_SWATCHES.map((swatch, idx) => {
                      const selected = colorDraft % 6 === idx;
                      const takenByOther = lobbyTakenColors.has(idx);
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={status !== "open" || takenByOther}
                          onClick={() => setColorDraft(idx)}
                          aria-pressed={selected}
                          aria-label={`${PLAYER_COLOR_LABELS[idx] ?? `Color ${idx + 1}`}${selected ? ", selected" : ""}${takenByOther ? ", taken by another player" : ""}`}
                          className={`relative flex h-12 items-center justify-center rounded-xl border transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500/55 disabled:cursor-not-allowed ${
                            takenByOther
                              ? "border-white/5 bg-slate-950/40 opacity-45 saturate-[0.35]"
                              : selected
                                ? "border-cyan-400/65 bg-slate-900/85 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.2)]"
                                : "border-white/10 bg-slate-950/60 hover:border-white/18 hover:bg-slate-900/70"
                          }`}
                        >
                          <span
                            className={`h-8 w-8 rounded-full border border-black/30 shadow-inner ${
                              selected && !takenByOther
                                ? "ring-2 ring-cyan-400 ring-offset-2 ring-offset-slate-950"
                                : "ring-1 ring-white/15"
                            }`}
                            style={{ backgroundColor: swatch }}
                          />
                          {takenByOther && (
                            <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-slate-950/55">
                              <Ban className="h-4 w-4 text-slate-400" aria-hidden />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <button
                  type="button"
                  onClick={applyCallsign}
                  disabled={
                    status !== "open" ||
                    lobbyTakenColors.has(((colorDraft % 6) + 6) % 6)
                  }
                  className="mt-6 h-12 w-full rounded-xl border border-cyan-500/50 bg-cyan-500/20 text-sm font-semibold text-cyan-50 transition hover:bg-cyan-500/28 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500/55 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Ready Up
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
      <div className="flex w-full flex-col gap-6 lg:mx-0 lg:grid lg:max-w-none lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.9fr)] lg:gap-8">
      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        aria-labelledby="lobby-session-heading"
        className={`${LOBBY_WIDGET_SESSION} lg:col-span-2`}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage: `linear-gradient(rgba(148,163,184,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.3) 1px, transparent 1px)`,
            backgroundSize: "24px 24px",
          }}
          aria-hidden
        />
        <div className="relative flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-cyan-200/90">
              Session
            </span>
            <span className="text-xs font-medium text-slate-500">Invite your squad</span>
          </div>

          <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-slate-500">
                <Hash className="h-4 w-4 shrink-0 text-cyan-500/70" aria-hidden />
                <p id="lobby-session-heading" className="font-mono text-[10px] uppercase tracking-[0.28em]">
                  Room code
                </p>
              </div>
              <p className="mt-2 break-all font-mono text-2xl font-semibold tracking-[0.12em] text-cyan-100 md:text-3xl md:tracking-[0.14em]">
                {shortRoomCode(roomId)}
              </p>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-400">
                Share the link from your browser bar so friends join this exact session. Everyone sees the same roster
                in real time.
              </p>
            </div>
            <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-[200px] sm:items-end">
              <button
                type="button"
                onClick={copyInvite}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-5 text-sm font-semibold text-cyan-50 shadow-sm transition hover:bg-cyan-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500/55 sm:w-auto md:min-h-11 md:text-sm"
              >
                {copyDone ? (
                  <Check className="h-4 w-4 text-emerald-400" aria-hidden />
                ) : (
                  <Copy className="h-4 w-4 text-cyan-200/80" aria-hidden />
                )}
                {copyDone ? "Copied to clipboard" : "Copy invite link"}
              </button>
              <p className="text-center text-[11px] text-slate-500 sm:text-right">
                Copies the full URL · room id is in the address bar
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-5">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/60 px-3 py-2 text-xs font-medium text-slate-300 md:text-[11px]">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  status === "open"
                    ? "bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.6)]"
                    : status === "connecting"
                      ? "animate-pulse bg-amber-400"
                      : "bg-red-400"
                }`}
                aria-hidden
              />
              <Radio className="h-3.5 w-3.5 opacity-70" aria-hidden />
              {status === "open" ? "Connected" : status === "connecting" ? "Connecting…" : status}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/60 px-3 py-2 text-xs font-medium text-slate-300 md:text-[11px]">
              <Users className="h-3.5 w-3.5 text-slate-500" aria-hidden />
              {playerCount} {playerCount === 1 ? "player" : "players"} in lobby
            </span>
            {error && (
              <span className="text-xs font-medium text-red-300 md:text-[11px]" role="alert">
                {error}
              </span>
            )}
          </div>
        </div>
      </motion.section>

      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.1 }}
        aria-labelledby="lobby-roster-heading"
        className={`${LOBBY_WIDGET} flex flex-col lg:col-start-1 lg:row-start-2 lg:min-h-0`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-emerald-200/90">
              Squad
            </span>
            <span className="text-xs font-medium text-slate-500">Who&apos;s here</span>
          </div>
          {status === "connecting" && (
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/60 px-2.5 py-1 text-[11px] text-slate-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              Syncing…
            </span>
          )}
        </div>
        <div className="mt-4 flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-slate-950/60 text-emerald-400/90">
            <Shield className="h-5 w-5" aria-hidden />
          </div>
          <div>
            <h2 id="lobby-roster-heading" className="text-base font-semibold text-slate-100">
              Squad roster
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">Live list: updates when players join or save their profile.</p>
          </div>
        </div>
        <ul
          className="mt-5 flex flex-col gap-2.5 lg:min-h-0 lg:flex-1 lg:max-h-[min(55vh,32rem)] lg:overflow-y-auto lg:pr-1"
          aria-label="Players in lobby"
        >
          {!snapshot || snapshot.players.length === 0 ? (
            <li className="rounded-xl border border-dashed border-white/12 bg-slate-950/35 px-4 py-10 text-center">
              <Users className="mx-auto h-8 w-8 text-slate-600" aria-hidden />
              <p className="mt-3 text-sm font-medium text-slate-400">No one here yet</p>
              <p className="mt-1 text-xs text-slate-600">Share the invite link: players appear as they connect.</p>
            </li>
          ) : (
            snapshot.players.map((p) => {
              const isYou = myConnectionId !== null && p.connectionId === myConnectionId;
              const isHostPlayer = snapshot.hostConnectionId === p.connectionId;
              const label =
                p.displayName.length > 0 ? p.displayName : isYou ? "Set your callsign" : "Recruit";
              const accent = PLAYER_ACCENT[p.colorIndex % PLAYER_ACCENT.length];
              const badge =
                p.displayName.length > 0 ? p.displayName : isYou ? "?" : "R";
              const ready = p.profileApplied === true;
              return (
                <li
                  key={p.connectionId || `seat-${p.playerIndex}`}
                  className={`flex min-h-[56px] items-center gap-3 rounded-xl border px-3 py-2.5 transition hover:border-white/15 sm:gap-4 sm:px-4 ${accent}`}
                >
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-black/20 bg-black/35 font-mono text-sm font-bold text-white/95 shadow-inner"
                    style={{
                      boxShadow: `inset 0 0 0 1px ${PLAYER_TERRITORY_FILLS[p.colorIndex % 6]}40`,
                    }}
                  >
                    {initials(badge === "?" ? "?" : badge)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-slate-100">{label}</p>
                    <p className="mt-0.5 font-mono text-[10px] tracking-wide text-slate-500/95">
                      {isYou ? "You · this browser" : "Connected"}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 sm:flex-col sm:items-end">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                        ready
                          ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                          : "border-slate-500/35 bg-slate-800/60 text-slate-400"
                      }`}
                    >
                      {ready ? "Ready" : "Pending"}
                    </span>
                    <div className="flex flex-wrap justify-end gap-1">
                      {isHostPlayer && (
                        <span className="rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-200">
                          Host
                        </span>
                      )}
                      {isYou && (
                        <span className="rounded-md border border-cyan-400/35 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-cyan-200">
                          You
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              );
            })
          )}
        </ul>
      </motion.section>

      <motion.section
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.12 }}
        className="relative overflow-hidden rounded-2xl border border-cyan-500/20 bg-gradient-to-br from-slate-900/85 via-slate-950/95 to-slate-900/70 shadow-[0_0_48px_-20px_rgba(34,211,238,0.18)] backdrop-blur-md lg:col-start-2 lg:row-start-2 lg:min-h-0 lg:self-start"
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage: `linear-gradient(rgba(148,163,184,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.35) 1px, transparent 1px)`,
            backgroundSize: "24px 24px",
          }}
          aria-hidden
        />
        <details
          id="match-settings-panel"
          open={matchSettingsPanelOpen}
          onToggle={(e) => setMatchSettingsPanelOpen(e.currentTarget.open)}
          className="group/match relative open:[&_summary]:border-b open:[&_summary]:border-white/5"
        >
          <summary className="list-none cursor-pointer px-5 py-5 transition hover:bg-white/[0.02] md:px-6 md:py-6 [&::-webkit-details-marker]:hidden">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-cyan-200/90">
                Rules
              </span>
              <span className="text-xs font-medium text-slate-500">House rules</span>
            </div>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-cyan-500/25 bg-cyan-500/10 shadow-[inset_0_1px_0_0_rgba(34,211,238,0.12)]">
                  <Settings2 className="h-6 w-6 text-cyan-300/90" aria-hidden />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="match-settings-title"
                      className="text-lg font-semibold tracking-tight text-slate-50 md:text-base"
                    >
                      Match settings
                    </h2>
                    <ChevronDown
                      className="h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 group-open/match:rotate-180"
                      aria-hidden
                    />
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                    {displayLobbySettings.startingArmiesPerPlayer} armies each · bonus wheel{" "}
                    {displayLobbySettings.bonusSpinsEnabled ? "on" : "off"}
                    {displayLobbySettings.bonusSpinsEnabled &&
                      ` · ${displayLobbySettings.territoriesPerSpinBonus} capture${displayLobbySettings.territoriesPerSpinBonus === 1 ? "" : "s"}/turn for spin`}
                    {" · "}
                    {displayLobbySettings.setupPlacementsPerTurn} setup action
                    {displayLobbySettings.setupPlacementsPerTurn === 1 ? "" : "s"}/turn
                    {" · "}
                    turbo attack default {displayLobbySettings.turboAttackByDefault ? "on" : "off"}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 flex-row items-center gap-3 sm:pt-0.5">
                {isHost ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-200/95">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" aria-hidden />
                    You control
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full border border-slate-600/50 bg-slate-900/60 px-3 py-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
                    View only
                  </span>
                )}
                <span className="hidden text-[11px] font-medium text-cyan-500/70 sm:inline md:hidden">Tap to expand</span>
              </div>
            </div>
          </summary>

        <div
          className={`relative flex flex-col gap-4 border-t border-white/5 px-5 py-5 md:px-6 md:py-6 ${!isHost ? "opacity-[0.92]" : ""}`}
        >
          <p className="max-w-2xl text-pretty text-sm leading-relaxed text-slate-400">
            Configure how this room plays before launch. Everyone sees the same values; only the host can change them.
          </p>
          {/* Bonus spins */}
          <div className="rounded-xl border border-white/10 bg-slate-950/40 p-4 shadow-inner shadow-black/25 md:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
              <div className="flex min-w-0 gap-3">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-fuchsia-500/12 text-fuchsia-300 ring-1 ring-fuchsia-500/20">
                  <Sparkles className="h-4 w-4" aria-hidden />
                </div>
                <div className="min-w-0 pt-0.5">
                  <p className="font-medium text-slate-100">Bonus wheel</p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-500">
                    Earn a spin phase next turn by capturing enough territories in one turn.
                  </p>
                </div>
              </div>
              <label className="relative inline-flex shrink-0 cursor-pointer items-center gap-3 self-start sm:pt-1">
                <span className="sr-only">Enable bonus spins</span>
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={displayLobbySettings.bonusSpinsEnabled}
                  disabled={!isHost || status !== "open"}
                  onChange={(e) => {
                    const v = e.target.checked;
                    setLobbySettingsDraft((s) => ({ ...s, bonusSpinsEnabled: v }));
                    sendLobbyGameSettings({ bonusSpinsEnabled: v });
                  }}
                />
                <span
                  className="relative h-8 w-[3.25rem] shrink-0 rounded-full border border-white/10 bg-slate-800/90 transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-fuchsia-500/55 peer-disabled:cursor-not-allowed peer-disabled:opacity-50 peer-checked:border-fuchsia-400/45 peer-checked:bg-fuchsia-600/90 peer-checked:[&>span]:translate-x-[1.25rem]"
                  aria-hidden
                >
                  <span className="pointer-events-none absolute left-0.5 top-0.5 block h-7 w-7 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out" />
                </span>
                <span className="min-w-[2rem] text-sm font-medium text-slate-300 tabular-nums" aria-hidden>
                  {displayLobbySettings.bonusSpinsEnabled ? "On" : "Off"}
                </span>
              </label>
            </div>

            {displayLobbySettings.bonusSpinsEnabled && (
              <div
                className="mt-5 border-t border-white/10 pt-5"
                role="group"
                aria-labelledby="spin-threshold-label"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                  <div className="min-w-0 flex-1">
                    <p id="spin-threshold-label" className="text-sm font-medium text-slate-200">
                      Captures needed per turn
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-500">
                      How many territories you must capture in a single turn to unlock the bonus wheel for your next
                      turn.
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5 sm:justify-end">
                    <label htmlFor="spin-threshold" className="sr-only">
                      Captures per spin bonus (1 to 10)
                    </label>
                    <input
                      id="spin-threshold"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={10}
                      aria-describedby="spin-threshold-hint"
                      className="h-11 w-[4.75rem] shrink-0 rounded-lg border border-white/12 bg-slate-900/90 px-2 text-center font-mono text-base tabular-nums text-slate-100 shadow-inner shadow-black/30 transition focus-visible:border-fuchsia-500/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-500/30 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
                      value={displayLobbySettings.territoriesPerSpinBonus}
                      disabled={!isHost || status !== "open"}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        const n = Number.isFinite(v) ? Math.min(10, Math.max(1, v)) : 1;
                        setLobbySettingsDraft((s) => ({ ...s, territoriesPerSpinBonus: n }));
                        queueLobbyNumericSettings({ territoriesPerSpinBonus: n });
                      }}
                    />
                    <span id="spin-threshold-hint" className="text-xs tabular-nums text-slate-500">
                      1–10
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Turbo attack default */}
          <div className="rounded-xl border border-white/10 bg-slate-950/40 p-4 shadow-inner shadow-black/25 md:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
              <div className="flex min-w-0 gap-3">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-300 ring-1 ring-emerald-500/20">
                  <Zap className="h-4 w-4" aria-hidden />
                </div>
                <div className="min-w-0 pt-0.5">
                  <p className="font-medium text-slate-100">Turbo attack default</p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-500">
                    When on, attacks start in turbo (multi-roll) mode; turn off so everyone starts in classic
                    single-roll until they enable turbo in the HUD.
                  </p>
                </div>
              </div>
              <label className="relative inline-flex shrink-0 cursor-pointer items-center gap-3 self-start sm:pt-1">
                <span className="sr-only">Turbo attack on by default</span>
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={displayLobbySettings.turboAttackByDefault}
                  disabled={!isHost || status !== "open"}
                  onChange={(e) => {
                    const v = e.target.checked;
                    setLobbySettingsDraft((s) => ({ ...s, turboAttackByDefault: v }));
                    sendLobbyGameSettings({ turboAttackByDefault: v });
                  }}
                />
                <span
                  className="relative h-8 w-[3.25rem] shrink-0 rounded-full border border-white/10 bg-slate-800/90 transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-emerald-500/55 peer-disabled:cursor-not-allowed peer-disabled:opacity-50 peer-checked:border-emerald-400/45 peer-checked:bg-emerald-600/90 peer-checked:[&>span]:translate-x-[1.25rem]"
                  aria-hidden
                >
                  <span className="pointer-events-none absolute left-0.5 top-0.5 block h-7 w-7 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out" />
                </span>
                <span className="min-w-[2rem] text-sm font-medium text-slate-300 tabular-nums" aria-hidden>
                  {displayLobbySettings.turboAttackByDefault ? "On" : "Off"}
                </span>
              </label>
            </div>
          </div>

          {/* Starting armies + tip */}
          <div className="grid gap-4 md:grid-cols-2 md:items-stretch">
            <div className="flex min-h-0 flex-col rounded-xl border border-white/10 bg-slate-950/40 p-4 shadow-inner shadow-black/25 md:p-5">
              <label htmlFor="starting-armies" className="text-sm font-medium text-slate-200">
                Starting armies (each player)
              </label>
              <p className="mt-1 flex-1 text-sm leading-relaxed text-slate-500">
                Total armies each player places during setup claim and deploy.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-white/5 pt-4">
                <label htmlFor="starting-armies" className="sr-only">
                  Starting armies per player, 1 to 99
                </label>
                <input
                  id="starting-armies"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={99}
                  aria-describedby="starting-armies-hint"
                  className="h-11 w-[4.75rem] rounded-lg border border-white/12 bg-slate-900/90 px-2 text-center font-mono text-base tabular-nums text-slate-100 shadow-inner shadow-black/30 transition focus-visible:border-cyan-500/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50 md:text-lg"
                  value={displayLobbySettings.startingArmiesPerPlayer}
                  disabled={!isHost || status !== "open"}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    const n = Number.isFinite(v) ? Math.min(99, Math.max(1, v)) : 8;
                    setLobbySettingsDraft((s) => ({ ...s, startingArmiesPerPlayer: n }));
                    queueLobbyNumericSettings({ startingArmiesPerPlayer: n });
                  }}
                />
                <p id="starting-armies-hint" className="text-xs leading-snug text-slate-500">
                  Range 1–99 · affects setup length
                </p>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-slate-600 md:hidden">
                Tip: lower counts speed up claims; higher counts allow heavier opening stacks.
              </p>
            </div>

            <aside className="hidden min-h-0 flex-col rounded-xl border border-white/10 bg-slate-950/40 p-4 shadow-inner shadow-black/25 md:flex md:p-5">
              <p className="text-sm font-medium text-slate-200">Tip</p>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-500">
                Lower army counts speed up the claim phase; higher counts allow heavier opening stacks. Align with your
                squad’s preferred pace.
              </p>
            </aside>
          </div>

          <details className="group/adv overflow-hidden rounded-xl border border-white/10 bg-slate-950/40 shadow-inner shadow-black/25 open:border-white/15">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 text-left transition hover:bg-white/[0.04] md:px-5 [&::-webkit-details-marker]:hidden">
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-800/90 text-slate-400 ring-1 ring-white/10">
                  <ChevronDown
                    className="h-4 w-4 transition-transform duration-200 group-open/adv:rotate-180"
                    aria-hidden
                  />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-100">Advanced</span>
                  <span className="mt-0.5 block text-xs leading-snug text-slate-500">Setup claim pacing (optional)</span>
                </span>
              </span>
            </summary>
            <div className="border-t border-white/10 px-4 pb-5 pt-4 md:px-5">
              <label htmlFor="placements-per-round" className="text-sm font-medium text-slate-200">
                Placements per setup round
              </label>
              <p className="mt-1 text-sm leading-relaxed text-slate-500">
                How many placement actions a player may take during setup claim before the turn passes to the next
                player.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <input
                  id="placements-per-round"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={10}
                  aria-describedby="placements-hint"
                  className="h-11 w-[4.75rem] rounded-lg border border-white/12 bg-slate-900/90 px-2 text-center font-mono text-base tabular-nums text-slate-100 shadow-inner shadow-black/30 transition focus-visible:border-slate-400/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/10 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
                  value={displayLobbySettings.setupPlacementsPerTurn}
                  disabled={!isHost || status !== "open"}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    const n = Number.isFinite(v) ? Math.min(10, Math.max(1, v)) : 1;
                    setLobbySettingsDraft((s) => ({ ...s, setupPlacementsPerTurn: n }));
                    queueLobbyNumericSettings({ setupPlacementsPerTurn: n });
                  }}
                />
                <p id="placements-hint" className="text-xs leading-snug text-slate-500">
                  1–10 · default 1 is classic Risk-style turns
                </p>
              </div>
            </div>
          </details>
        </div>
        </details>
      </motion.section>

      {snapshot.hostConnectionId === myConnectionId && playerCount >= 2 && (
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="overflow-hidden rounded-2xl border border-emerald-500/35 bg-gradient-to-br from-emerald-950/50 via-slate-950/80 to-slate-950/90 p-6 shadow-[0_0_40px_-16px_rgba(52,211,153,0.35)] backdrop-blur-md md:p-7 lg:col-span-2 lg:row-start-3"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md border border-emerald-400/30 bg-emerald-500/15 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-emerald-200">
              Launch
            </span>
            <span className="text-xs font-medium text-emerald-200/70">Host only</span>
          </div>
          <div className="mt-4 flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10">
              <Play className="h-5 w-5 text-emerald-300" aria-hidden />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold text-emerald-50 md:text-sm">Start the match</p>
              <p className="mt-1 text-sm leading-relaxed text-emerald-200/75">
                Requires at least two players and everyone saved their callsign &amp; color.
              </p>
            </div>
          </div>
          {(() => {
            const readyCount = snapshot.players.filter((p) => p.profileApplied).length;
            const total = snapshot.players.length;
            const allReady = snapshot.players.every((p) => p.profileApplied);
            return (
              <div className="mt-5">
                <div className="mb-2 flex items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-wide text-emerald-200/60">
                  <span>Readiness</span>
                  <span className="font-mono tabular-nums text-emerald-100/90">
                    {readyCount}/{total} ready
                  </span>
                </div>
                <div
                  className="h-2 overflow-hidden rounded-full bg-black/40"
                  role="progressbar"
                  aria-valuenow={readyCount}
                  aria-valuemin={0}
                  aria-valuemax={total}
                  aria-label={`${readyCount} of ${total} players ready`}
                >
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-[width] duration-300"
                    style={{ width: `${total > 0 ? (readyCount / total) * 100 : 0}%` }}
                  />
                </div>
                {!allReady && (
                  <p className="mt-3 text-sm text-amber-200/90">
                    Waiting for everyone to tap <span className="font-semibold">Ready Up</span>.
                  </p>
                )}
              </div>
            );
          })()}
          <button
            type="button"
            onClick={sendStartGame}
            disabled={status !== "open" || !snapshot.players.every((p) => p.profileApplied)}
            className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/25 px-5 text-base font-semibold text-emerald-50 shadow-lg shadow-emerald-950/40 transition hover:bg-emerald-500/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400/50 disabled:cursor-not-allowed disabled:opacity-40 md:min-h-11 md:text-sm"
          >
            <Play className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
            Begin operation
          </button>
        </motion.section>
      )}

      </div>
      )}

      </>
      )}

      {!snapshot && status === "open" && (
        <p className="flex w-full items-center justify-center gap-2 text-center text-sm text-slate-500">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-slate-600" aria-hidden />
          Syncing channel…
        </p>
      )}
      </div>
    </div>
  );
}

export function GameRoomClient({ roomId }: { roomId: string }) {
  const host = getPartyHost();

  if (!host) {
    return (
      <div className="flex w-full max-w-2xl flex-col gap-6">
        <MissingHost />
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-none flex-col">
      <GameRoomInner key={roomId} roomId={roomId} host={host} />
    </div>
  );
}

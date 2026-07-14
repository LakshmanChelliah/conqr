"use client";

/**
 * Room shell: wires PartySocket state into lobby vs battle UI.
 *
 * Owns callsign/color drafts, tutorial / game-over / eliminated overlays,
 * quickmatch (`?quickmatch=bots`) and spectator (`?spectator=1`) modes, and
 * copy-invite UX. Game rules and snapshots remain server-authoritative —
 * this component only orchestrates presentation and outbound intents.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import { GameBattleView } from "@/components/game-battle-view";
import { ActionHintToast } from "@/components/action-hint-toast";
import { EliminatedOverlay } from "@/components/eliminated-overlay";
import { GameOverModal } from "@/components/game-over-modal";
import { MissingPartyHost } from "@/components/missing-party-host";
import { ReconnectGraceBanner } from "@/components/reconnect-grace-banner";
import { FirstRunTutorial } from "@/components/first-run-tutorial";
import { LobbySetupModal } from "@/components/lobby/lobby-setup-modal";
import { LobbyView } from "@/components/lobby/lobby-view";
import { useGameFeel } from "@/hooks/use-game-feel";
import { useGameSocket } from "@/hooks/use-game-socket";
import { readTutorialDismissed, writeTutorialDismissed } from "@/lib/tutorial-storage";
import { copyTextToClipboard } from "@/lib/copy-to-clipboard";
import { GAME_OVER_MODAL_BUFFER_MS, combatDiceFeedbackDelayMs } from "@/lib/combat-dice-timing";
import {
  MAX_CALLSIGN,
  readStoredCallsign,
  readStoredLobbyColor,
  writeStoredCallsign,
  writeStoredLobbyColor,
} from "@/lib/game-room-session-storage";
import { firstFreeLobbyColor, lobbyTakenColorIndices, normalizeColorIndex } from "@/lib/lobby-colors";
import { resolveMySeat } from "@/lib/resolve-my-seat";
import { roomHeaderCopy } from "@/lib/room-header-copy";
import {
  DEFAULT_GAME_LOBBY_SETTINGS,
  type GameLobbySettings,
} from "@/types/game-room";

function getPartyHost(): string | null {
  const h = process.env.NEXT_PUBLIC_PARTYKIT_HOST?.trim();
  return h && h.length > 0 ? h : null;
}

function GameRoomInner({ roomId, host }: { roomId: string; host: string }) {
  const searchParams = useSearchParams();
  /**
   * `?quickmatch=bots` lands the host into a pre-configured room: 3 Veteran
   * bots are added and the match auto-starts as soon as the socket is ready.
   * Detection is read once on mount so navigations within the room don't
   * re-trigger the flow.
   */
  const quickmatchMode = searchParams?.get("quickmatch") === "bots";
  /**
   * `?spectator=1` is the explicit opt-in read-only flag: the WebSocket
   * announces spectator intent on the query string so PartyKit skips lobby
   * seat creation, and the client suppresses the profile / Ready Up modal.
   */
  const spectatorMode = (() => {
    const v = searchParams?.get("spectator") ?? searchParams?.get("as");
    return v === "1" || v === "true" || v === "spectator";
  })();
  const {
    status,
    error,
    snapshot,
    myConnectionId,
    resumeMeta,
    actionHint,
    socketRef,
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
  } = useGameSocket({ host, roomId, spectator: spectatorMode });

  const prefersReducedMotion = useReducedMotion();
  const [callsignDraft, setCallsignDraft] = useState(() => readStoredCallsign());
  const [colorDraft, setColorDraft] = useState(0);
  const [copyDone, setCopyDone] = useState(false);
  const [eliminatedOverlayDismissed, setEliminatedOverlayDismissed] = useState(false);
  const [gameOverOverlayDismissed, setGameOverOverlayDismissed] = useState(false);
  const [gameOverRevealAllowed, setGameOverRevealAllowed] = useState(false);
  const [lobbySettingsDraft, setLobbySettingsDraft] = useState<GameLobbySettings>(DEFAULT_GAME_LOBBY_SETTINGS);
  const [matchSettingsPanelOpen, setMatchSettingsPanelOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  /** Truthy when the user explicitly clicked "Set up" / "Edit" on their roster row. */
  const [seatEditorRequested, setSeatEditorRequested] = useState(false);
  /** Sticky: once the first-time modal is dismissed in this lobby visit, do not auto-open it again. */
  const [firstTimeSetupDismissed, setFirstTimeSetupDismissed] = useState(false);
  const lobbyColorHydrated = useRef(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gameOverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync the match settings panel with viewport on first paint, then on resize.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setMatchSettingsPanelOpen(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Re-sync the match settings panel when (re-)entering lobby.
  useEffect(() => {
    if (snapshot?.phase !== "lobby" || typeof window === "undefined") return;
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- viewport sync on phase transition */
    setMatchSettingsPanelOpen(window.matchMedia("(min-width: 1024px)").matches);
  }, [snapshot?.phase]);

  // Reset dismissals when we re-enter lobby (e.g. host "Play again").
  useEffect(() => {
    if (snapshot?.phase === "lobby") {
      /* eslint-disable react-hooks/set-state-in-effect -- snapshot-driven resets */
      setEliminatedOverlayDismissed(false);
      setGameOverOverlayDismissed(false);
      setSeatEditorRequested(false);
      setFirstTimeSetupDismissed(false);
      /* eslint-enable react-hooks/set-state-in-effect */
    }
  }, [snapshot?.phase]);

  // Mirror authoritative PartyKit lobby settings into our editable draft.
  useEffect(() => {
    if (snapshot?.phase === "lobby" && snapshot.lobbyGameSettings) {
      /* eslint-disable-next-line react-hooks/set-state-in-effect -- external snapshot sync */
      setLobbySettingsDraft(snapshot.lobbyGameSettings);
    }
  }, [snapshot?.phase, snapshot?.revision, snapshot?.lobbyGameSettings]);

  // Drop the one-shot lobby color hydration flag when we leave lobby; next
  // lobby visit re-evaluates storage / seat.
  useEffect(() => {
    if (snapshot?.phase !== "lobby") {
      lobbyColorHydrated.current = false;
    }
  }, [snapshot?.phase]);

  // Lobby: sync color from server when confirmed; otherwise default once from storage or seat.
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
    pick = normalizeColorIndex(pick);
    if (taken.has(pick)) {
      pick = firstFreeLobbyColor(taken);
      writeStoredLobbyColor(pick);
    }
    setColorDraft(pick);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [snapshot, myConnectionId]);

  // Game-over reveal timing — wait for the last dice animation to settle.
  useEffect(() => {
    if (snapshot?.phase !== "ended") {
      /* eslint-disable react-hooks/set-state-in-effect -- snapshot-driven reset */
      setGameOverOverlayDismissed(false);
      setGameOverRevealAllowed(false);
      /* eslint-enable react-hooks/set-state-in-effect */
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
    if (gameOverTimerRef.current) clearTimeout(gameOverTimerRef.current);
    gameOverTimerRef.current = setTimeout(() => {
      gameOverTimerRef.current = null;
      setGameOverRevealAllowed(true);
    }, delayMs);
    return () => {
      if (gameOverTimerRef.current) {
        clearTimeout(gameOverTimerRef.current);
        gameOverTimerRef.current = null;
      }
    };
  }, [snapshot?.phase, snapshot?.revision, snapshot?.lastCombat, prefersReducedMotion]);

  // Cleanup any standalone timers on unmount.
  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      if (gameOverTimerRef.current) clearTimeout(gameOverTimerRef.current);
    };
  }, []);

  /**
   * Quickmatch-vs-bots auto-flow. Runs at most once per visit:
   *   1. wait for socket open + first lobby snapshot,
   *   2. confirm this client is the host and the only seat,
   *   3. confirm the host profile (callsign + color),
   *   4. fan out 3 `addBot` messages (Veteran),
   *   5. send `startGame` once the snapshot reflects 4 seats.
   *
   * State machine lives in a single ref so React re-renders don't reset
   * progress. We gate every step on the latest server snapshot so a slow
   * network or a duplicate render never double-fires.
   */
  const quickmatchStateRef = useRef<"idle" | "profiled" | "botsAdded" | "started">("idle");
  useEffect(() => {
    if (!quickmatchMode) return;
    if (status !== "open" || !snapshot || !myConnectionId) return;
    if (snapshot.phase !== "lobby") return;
    const meRow = snapshot.players.find((p) => p.connectionId === myConnectionId);
    if (!meRow) return;
    /** Only fire when we are the sole human host of an empty room. */
    if (snapshot.hostConnectionId !== myConnectionId) return;
    const humans = snapshot.players.filter((p) => !p.isBot);
    if (humans.length > 1) return;

    if (quickmatchStateRef.current === "idle") {
      if (!meRow.profileApplied) {
        const callsign = (callsignDraft.trim().slice(0, MAX_CALLSIGN) || "Commander");
        writeStoredCallsign(callsign);
        writeStoredLobbyColor(colorDraft);
        sendLobbyProfile(callsign, colorDraft);
        return;
      }
      quickmatchStateRef.current = "profiled";
    }
    if (quickmatchStateRef.current === "profiled") {
      const botCount = snapshot.players.filter((p) => p.isBot).length;
      if (botCount < 3) {
        /** Fan-out one bot per tick so the server processes them in order. */
        sendAddBot("veteran");
        return;
      }
      quickmatchStateRef.current = "botsAdded";
    }
    if (quickmatchStateRef.current === "botsAdded") {
      /** Wait until the snapshot reflects exactly 4 ready seats before starting. */
      const allReady = snapshot.players.every((p) => p.profileApplied);
      if (snapshot.players.length >= 4 && allReady) {
        sendStartGame();
        quickmatchStateRef.current = "started";
      }
    }
  }, [
    quickmatchMode,
    status,
    snapshot,
    myConnectionId,
    callsignDraft,
    colorDraft,
    sendLobbyProfile,
    sendAddBot,
    sendStartGame,
  ]);

  // Derived seat info.
  const mySeat = useMemo(() => {
    if (!snapshot || spectatorMode) return undefined;
    return resolveMySeat(snapshot.players, snapshot.phase, myConnectionId, resumeMeta?.playerIndex ?? null);
  }, [snapshot, myConnectionId, resumeMeta?.playerIndex, spectatorMode]);

  useGameFeel({ snapshot, emoteEvents, myPlayerIndex: mySeat?.playerIndex ?? null });

  /** Auto-open the tutorial the first time we land on an active match (post-lobby). */
  useEffect(() => {
    if (!snapshot) return;
    if (spectatorMode) return;
    if (snapshot.phase === "lobby" || snapshot.phase === "ended") return;
    if (mySeat?.status !== "active") return;
    if (readTutorialDismissed()) return;
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot first-run nudge */
    setTutorialOpen(true);
  }, [snapshot, mySeat?.status, spectatorMode]);

  const closeTutorial = useCallback(() => {
    setTutorialOpen(false);
    writeTutorialDismissed();
  }, []);
  const openTutorial = useCallback(() => setTutorialOpen(true), []);

  const lobbyTakenColors = useMemo(
    () => lobbyTakenColorIndices(snapshot ?? null, myConnectionId),
    [snapshot, myConnectionId]
  );

  // When a player picks a color that becomes taken before Ready Up, auto-bump
  // to the next free color so they can ship the action without re-selecting.
  useEffect(() => {
    if (snapshot?.phase !== "lobby" || !myConnectionId) return;
    const me = snapshot.players.find((p) => p.connectionId === myConnectionId);
    if (!me || me.profileApplied) return;
    const d = normalizeColorIndex(colorDraft);
    if (!lobbyTakenColors.has(d)) return;
    const next = firstFreeLobbyColor(lobbyTakenColors);
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- avoid Ready Up while draft matches a taken color */
    setColorDraft(next);
    writeStoredLobbyColor(next);
  }, [snapshot, myConnectionId, colorDraft, lobbyTakenColors]);

  const applyCallsign = useCallback(() => {
    const trimmed = callsignDraft.trim().slice(0, MAX_CALLSIGN);
    writeStoredCallsign(trimmed);
    writeStoredLobbyColor(colorDraft);
    sendLobbyProfile(trimmed.length > 0 ? trimmed : "", colorDraft);
    setSeatEditorRequested(false);
  }, [callsignDraft, colorDraft, sendLobbyProfile]);

  const copyInvite = useCallback(() => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    void (async () => {
      const ok = await copyTextToClipboard(url);
      if (!ok) return;
      setCopyDone(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        copyTimerRef.current = null;
        setCopyDone(false);
      }, 2000);
    })();
  }, []);

  /**
   * Build a spectator URL by appending `spectator=1` to the current location.
   * Recipients of this link skip seat creation and watch read-only via the
   * same WebSocket the server is already broadcasting to all connections.
   */
  const copySpectatorLink = useCallback(() => {
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    url.searchParams.set("spectator", "1");
    /** Strip query params unrelated to spectating so the link stays clean. */
    url.searchParams.delete("quickmatch");
    void (async () => {
      const ok = await copyTextToClipboard(url.toString());
      if (!ok) return;
      setCopyDone(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        copyTimerRef.current = null;
        setCopyDone(false);
      }, 2000);
    })();
  }, []);

  const isLobby = snapshot?.phase === "lobby";

  const myLobbyRow = useMemo(
    () =>
      snapshot && myConnectionId
        ? snapshot.players.find((p) => p.connectionId === myConnectionId)
        : undefined,
    [snapshot, myConnectionId]
  );

  const showEliminatedModal =
    Boolean(snapshot && snapshot.phase === "playing" && mySeat?.status === "eliminated") &&
    !eliminatedOverlayDismissed;
  const showGameOverModal =
    Boolean(snapshot && snapshot.phase === "ended") && gameOverRevealAllowed && !gameOverOverlayDismissed;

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

  const needsFirstTimeSetup = Boolean(
    !spectatorMode &&
      isLobby &&
      snapshot &&
      status === "open" &&
      myConnectionId &&
      (!myLobbyRow || !myLobbyRow.profileApplied)
  );
  const setupModalOpen =
    (needsFirstTimeSetup && !firstTimeSetupDismissed) || (!spectatorMode && seatEditorRequested);

  return (
    <div className="flex flex-col gap-8">
      <header
        className={
          isLobby
            ? "parchment-surface rounded-xl px-4 pb-6 pt-1 md:px-6 md:pb-7 md:pt-1"
            : "parchment-surface-strong rounded-xl px-4 py-5 md:px-6 md:py-6"
        }
      >
        <Link
          href="/"
          className="inline-flex min-h-11 items-center gap-2 rounded-lg px-1 text-sm font-medium text-[color:var(--wax-red)] transition hover:text-[color:var(--wax-red-bright)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-red)] md:min-h-10"
        >
          <span aria-hidden className="text-lg leading-none text-[color:var(--wax-red)]/80">
            ←
          </span>
          Back to home
        </Link>
        <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-[color:var(--ink-faint)] md:mt-5">
          {header.kicker}
        </p>
        <h1 className="mt-1.5 text-3xl font-bold tracking-tight text-[color:var(--ink-strong)] md:text-4xl">
          {header.title}
        </h1>
        {header.subtitle ? (
          <p className="mt-2 max-w-xl text-pretty text-base leading-relaxed text-[color:var(--ink-faint)] md:text-sm">
            {header.subtitle}
          </p>
        ) : null}
      </header>

      <div className={`flex flex-col ${isLobby ? "gap-0" : "gap-6"}`}>
        <ActionHintToast message={actionHint} fullWidth={isLobby} />

        {spectatorMode && snapshot && (
          <div
            role="status"
            className="parchment-surface mx-auto flex w-full max-w-[min(100%,80rem)] items-start gap-3 rounded-xl border border-[color:var(--wax-gold)]/45 bg-[color:var(--wax-gold)]/10 px-4 py-3 text-xs text-[color:var(--ink-strong)] md:text-sm"
          >
            <span
              aria-hidden
              className="mt-0.5 inline-flex h-2 w-2 shrink-0 rounded-full bg-[color:var(--wax-gold)] shadow-[0_0_10px_rgba(168,114,26,0.5)]"
            />
            <p className="leading-snug">
              <span className="font-semibold text-[color:var(--wax-gold)]">Spectator mode.</span> You can
              watch the match in real time, but cannot take a seat or send actions. Drop the{" "}
              <span className="font-mono">?spectator=1</span> from the URL to join a future lobby.
            </p>
          </div>
        )}

        {snapshot && !isLobby && (
          <div className="relative mx-auto w-full max-w-[min(100%,80rem)] flex flex-col gap-4">
            <ReconnectGraceBanner players={snapshot.players} />
            <GameBattleView
              snapshot={snapshot}
              myConnectionId={myConnectionId}
              pendingResumePlayerIndex={spectatorMode ? null : (resumeMeta?.playerIndex ?? null)}
              socketRef={socketRef}
              suppressDiceOverlay={snapshot.phase === "ended" && gameOverRevealAllowed}
              emoteEvents={emoteEvents}
              onSendEmote={sendEmote}
              onOpenTutorial={openTutorial}
              dossier={dossier}
              onTradeCards={sendTradeCards}
            />

            <EliminatedOverlay
              open={showEliminatedModal}
              onSpectate={() => setEliminatedOverlayDismissed(true)}
            />

            {snapshot.phase === "ended" && (
              <GameOverModal
                open={showGameOverModal}
                snapshot={snapshot}
                isHost={isHost}
                isConnectionOpen={status === "open"}
                viewerWon={viewerWonTheMatch}
                winnerDisplayName={winnerDisplayName}
                onPlayAgain={sendReturnToLobby}
                onRematchSameSeed={(seed) => {
                  // Pin the next match's seed BEFORE handing control back to the
                  // lobby; settings persist across returnToLobby so the host's
                  // next "Start" reuses this exact dice/card/mission trajectory.
                  sendLobbyGameSettings({ matchSeed: seed });
                  sendReturnToLobby();
                }}
                onDismiss={() => setGameOverOverlayDismissed(true)}
              />
            )}
          </div>
        )}

        {snapshot && isLobby && (
          <>
            <LobbyView
              snapshot={snapshot}
              roomId={roomId}
              myConnectionId={myConnectionId}
              status={status}
              error={error}
              copyDone={copyDone}
              isHost={isHost}
              settings={displayLobbySettings}
              panelOpen={matchSettingsPanelOpen}
              onPanelOpenChange={setMatchSettingsPanelOpen}
              onCopyInvite={copyInvite}
              onCopySpectator={copySpectatorLink}
              isSpectator={spectatorMode}
              onEditSeat={() => setSeatEditorRequested(true)}
              onStartGame={sendStartGame}
              onSetSettingsDraft={(updater) =>
                setLobbySettingsDraft((s) => (typeof updater === "function" ? updater(s) : updater))
              }
              sendLobbyGameSettings={sendLobbyGameSettings}
              queueLobbyNumericSettings={queueLobbyNumericSettings}
              onAddBot={sendAddBot}
              onRemoveBot={sendRemoveBot}
            />

            <LobbySetupModal
              open={setupModalOpen}
              isConnectionOpen={status === "open"}
              seatPresent={Boolean(myLobbyRow)}
              callsignDraft={callsignDraft}
              onCallsignChange={setCallsignDraft}
              colorDraft={colorDraft}
              onColorChange={setColorDraft}
              takenColors={lobbyTakenColors}
              onSubmit={applyCallsign}
              onClose={() => {
                setSeatEditorRequested(false);
                setFirstTimeSetupDismissed(true);
              }}
            />
          </>
        )}

        {!snapshot && status === "open" && (
          <p className="flex w-full items-center justify-center gap-2 text-center text-sm text-[color:var(--ink-faint)]">
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[color:var(--wax-red)]/80" aria-hidden />
            Unrolling the dispatches…
          </p>
        )}
      </div>

      <FirstRunTutorial open={tutorialOpen} onClose={closeTutorial} />
    </div>
  );
}

export function GameRoomClient({ roomId }: { roomId: string }) {
  const host = getPartyHost();

  if (!host) {
    return (
      <div className="flex w-full max-w-2xl flex-col gap-6">
        <MissingPartyHost />
      </div>
    );
  }

  return (
    <div className="flex w-full max-w-none flex-col">
      <GameRoomInner key={roomId} roomId={roomId} host={host} />
    </div>
  );
}

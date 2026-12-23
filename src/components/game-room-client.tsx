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
import { useSearchParams } from "next/navigation";
import { useReducedMotion } from "framer-motion";
import { GameBattleView } from "@/components/game-battle-view";
import { ActionHintToast } from "@/components/action-hint-toast";
import { EliminatedOverlay } from "@/components/eliminated-overlay";
import { GameOverModal } from "@/components/game-over-modal";
import { MissingPartyHost } from "@/components/missing-party-host";
import { ReconnectGraceBanner } from "@/components/reconnect-grace-banner";
import { FirstRunTutorial } from "@/components/first-run-tutorial";
import { LobbySetupModal } from "@/components/lobby/lobby-setup-modal";
import type { CopiedLink } from "@/components/lobby/session-bar";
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
  const [copied, setCopied] = useState<CopiedLink>(null);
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

  const copyLink = useCallback(async (kind: "invite" | "spectator") => {
    const url = new URL(window.location.href);
    // Guests should land in the plain room, whatever brought the host here.
    url.search = "";
    if (kind === "spectator") url.searchParams.set("spectator", "1");
    if (!(await copyTextToClipboard(url.toString()))) return;
    setCopied(kind);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => {
      copyTimerRef.current = null;
      setCopied(null);
    }, 2000);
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

  const needsFirstTimeSetup = Boolean(
    !spectatorMode &&
      !quickmatchMode &&
      isLobby &&
      snapshot &&
      status === "open" &&
      myConnectionId &&
      (!myLobbyRow || !myLobbyRow.profileApplied)
  );
  const setupModalOpen =
    (needsFirstTimeSetup && !firstTimeSetupDismissed) || (!spectatorMode && seatEditorRequested);

  const overlays = (
    <>
      <ActionHintToast message={actionHint} />
      <FirstRunTutorial open={tutorialOpen} onClose={closeTutorial} />
    </>
  );

  if (!snapshot) {
    return (
      <main className="flex flex-1 items-center justify-center p-6 text-center">
        <p role="status" className="font-display text-2xl text-felt-ink">
          {error ?? (status === "closed" ? "Lost the connection. Trying again" : "Setting up the board")}
        </p>
        {overlays}
      </main>
    );
  }

  if (isLobby) {
    return (
      <main className="mx-auto w-full max-w-[76rem] px-4 pb-8 pt-3 md:px-6 md:pt-6">
        <h1 className="font-display text-4xl text-felt-ink md:text-5xl">Who&apos;s playing?</h1>
        {(spectatorMode || error || status !== "open") && (
          <p role="status" className="mt-2 text-lg font-bold text-felt-ink-soft">
            {error ?? (status !== "open" ? "Reconnecting" : "You are watching. The match shows up here when it starts.")}
          </p>
        )}
        <div className="mt-5 md:mt-7">
          <LobbyView
            snapshot={snapshot}
            roomId={roomId}
            myConnectionId={myConnectionId}
            isConnectionOpen={status === "open"}
            copied={copied}
            isHost={isHost}
            settings={displayLobbySettings}
            panelOpen={matchSettingsPanelOpen}
            onPanelOpenChange={setMatchSettingsPanelOpen}
            onCopyInvite={() => void copyLink("invite")}
            onCopySpectator={() => void copyLink("spectator")}
            onEditSeat={() => setSeatEditorRequested(true)}
            onStartGame={sendStartGame}
            onSetSettingsDraft={setLobbySettingsDraft}
            sendLobbyGameSettings={sendLobbyGameSettings}
            queueLobbyNumericSettings={queueLobbyNumericSettings}
            onAddBot={sendAddBot}
            onRemoveBot={sendRemoveBot}
          />
        </div>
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
        {overlays}
      </main>
    );
  }

  return (
    // A phone gets the whole screen under the header, so the board never scrolls away from its controls.
    <main className="flex h-[calc(100dvh-3.5rem)] flex-col overflow-hidden roomy:h-auto roomy:flex-1 roomy:overflow-visible">
      <ReconnectGraceBanner players={snapshot.players} />
      <GameBattleView
        snapshot={snapshot}
        myConnectionId={myConnectionId}
        pendingResumePlayerIndex={spectatorMode ? null : (resumeMeta?.playerIndex ?? null)}
        socketRef={socketRef}
        emoteEvents={emoteEvents}
        onSendEmote={sendEmote}
        onOpenTutorial={openTutorial}
        dossier={dossier}
        onTradeCards={sendTradeCards}
        onOpenResults={gameOverOverlayDismissed ? () => setGameOverOverlayDismissed(false) : undefined}
      />
      <EliminatedOverlay open={showEliminatedModal} onSpectate={() => setEliminatedOverlayDismissed(true)} />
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
      {overlays}
    </main>
  );
}

export function GameRoomClient({ roomId }: { roomId: string }) {
  const host = getPartyHost();

  if (!host) {
    return (
      <main className="mx-auto w-full max-w-2xl p-6">
        <MissingPartyHost />
      </main>
    );
  }

  return <GameRoomInner key={roomId} roomId={roomId} host={host} />;
}

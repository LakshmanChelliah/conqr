"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type PartySocket from "partysocket";
import { Maximize2, Minimize2 } from "lucide-react";
import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { CombatDiceOverlay } from "@/components/CombatDiceOverlay";
import { GameTurnBanner } from "@/components/game-turn-banner";
import { GameHUD } from "@/components/GameHUD";
import { MobileBattleDock } from "@/components/mobile-battle-dock";
import { MobileTroopSelectionDialog } from "@/components/mobile-troop-selection-dialog";
import { MobileTurnAckDialog } from "@/components/mobile-turn-ack-dialog";
import { InGameSquadRoster } from "@/components/in-game-squad-roster";
import { MatchStatsPanel } from "@/components/match-stats-panel";
import { RiskBoardMap } from "@/components/RiskBoardMap";
import { TERRITORY_BY_ID } from "@/data/risk-board";
import { useMobileMapLayout } from "@/hooks/use-mobile-map";
import { COMBAT_DICE_ROLL_MS, COMBAT_DICE_SPRING_SETTLE_MS, combatDiceFeedbackDelayMs } from "@/lib/combat-dice-timing";
import { localBattleOutcome } from "@/lib/combat-outcome";
import { computeAcceptableTerritoryIds } from "@/lib/map-acceptable-inputs";
import { getMobileBattleGuidance } from "@/lib/mobile-battle-guidance";
import type { ClientToServerMessage, RoomSnapshot } from "@/types/game-room";

type Props = {
  snapshot: RoomSnapshot;
  myConnectionId: string | null;
  /** While reconnecting, connection id is empty on the seat: match by stable seat index from stored resume meta. */
  pendingResumePlayerIndex?: number | null;
  socketRef: React.RefObject<PartySocket | null>;
  /** When true, hide the combat dice overlay (e.g. game-over modal is taking focus). */
  suppressDiceOverlay?: boolean;
};

const MOBILE_CAPTURE_PROMPT_BUFFER_MS = 1250;
const MOBILE_CAPTURE_DEFAULT_DICE_WAIT_MS =
  COMBAT_DICE_ROLL_MS.normal + COMBAT_DICE_SPRING_SETTLE_MS + MOBILE_CAPTURE_PROMPT_BUFFER_MS;

function send(socketRef: React.RefObject<PartySocket | null>, msg: ClientToServerMessage) {
  const s = socketRef.current;
  if (!s || s.readyState !== WebSocket.OPEN) return;
  s.send(JSON.stringify(msg));
}

const subscribeToClientReady = () => () => {};

function useClientReady() {
  return useSyncExternalStore(subscribeToClientReady, () => true, () => false);
}

export function GameBattleView({
  snapshot,
  myConnectionId,
  pendingResumePlayerIndex = null,
  socketRef,
  suppressDiceOverlay,
}: Props) {
  const mobileMap = useMobileMapLayout();
  const [mobileMapFullscreen, setMobileMapFullscreen] = useState(false);
  const isMobileMapFullscreen = mobileMap && mobileMapFullscreen;
  const portalReady = useClientReady();
  const battleShakeControls = useAnimationControls();
  const prefersReducedMotion = useReducedMotion();

  const mySeat = useMemo(() => {
    if (myConnectionId) {
      const byConn = snapshot.players.find((p) => p.connectionId === myConnectionId);
      if (byConn) return byConn;
    }
    if (pendingResumePlayerIndex !== null && pendingResumePlayerIndex !== undefined) {
      return snapshot.players.find((p) => p.playerIndex === pendingResumePlayerIndex);
    }
    return undefined;
  }, [snapshot.players, myConnectionId, pendingResumePlayerIndex]);
  const myPlayerIndex = mySeat?.playerIndex ?? null;
  const canControl = mySeat?.status === "active";

  const [attackFromId, setAttackFromId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [fortifyFrom, setFortifyFrom] = useState<string | null>(null);
  const [fortifyTo, setFortifyTo] = useState<string | null>(null);
  const [fortifyAmount, setFortifyAmount] = useState(1);
  const [attackUseTurbo, setAttackUseTurbo] = useState(
    () => snapshot.gameRules?.turboAttackByDefault ?? true
  );
  const [captureMove, setCaptureMove] = useState({ key: "none", value: 1 });
  const [mobileReinforceTargetId, setMobileReinforceTargetId] = useState<string | null>(null);
  const [mobileReinforceAmount, setMobileReinforceAmount] = useState(1);
  const [dismissedMobileCaptureKey, setDismissedMobileCaptureKey] = useState<string | null>(null);
  const [mobileCapturePromptReadyKey, setMobileCapturePromptReadyKey] = useState<string | null>(null);
  const [activeMobileAckKey, setActiveMobileAckKey] = useState<string | null>(null);
  const lastMobilePhaseAckKeyRef = useRef<string | null>(null);

  const playing = snapshot.playing;
  /** Must not depend on `playing`: it is undefined during setup. */
  const activeTurnIndex = snapshot.setup?.activePlayerIndex ?? snapshot.playing?.activePlayerIndex;
  const isMyTurn =
    canControl &&
    myPlayerIndex !== null &&
    typeof activeTurnIndex === "number" &&
    activeTurnIndex === myPlayerIndex;

  const fortifyMax = useMemo(() => {
    if (playing?.subPhase !== "fortify" || !fortifyFrom) return 0;
    const n = snapshot.territoryState[fortifyFrom]?.armies ?? 0;
    return Math.max(0, n - 1);
  }, [playing?.subPhase, fortifyFrom, snapshot.territoryState]);

  useEffect(() => {
    if (playing?.subPhase !== "fortify" || fortifyMax <= 0) return;
    queueMicrotask(() => {
      setFortifyAmount((a) => Math.min(Math.max(1, a), fortifyMax));
    });
  }, [fortifyMax, playing?.subPhase, fortifyFrom, snapshot.revision]);

  const pendingCapture = snapshot.playing?.pendingCapture;
  const pendingCaptureKey = pendingCapture
    ? `${pendingCapture.fromTerritoryId}:${pendingCapture.toTerritoryId}:${pendingCapture.minMove}:${pendingCapture.maxMove}`
    : "none";
  const pendingCapturePromptKey =
    pendingCapture && pendingCaptureKey !== "none" ? `${snapshot.revision}:${pendingCaptureKey}` : "none";
  const captureArmies =
    captureMove.key === pendingCaptureKey ? captureMove.value : pendingCapture?.minMove ?? 1;
  const handleCaptureArmiesChange = useCallback(
    (value: number) => {
      setCaptureMove({ key: pendingCaptureKey, value });
    },
    [pendingCaptureKey]
  );

  useEffect(() => {
    if (!isMobileMapFullscreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isMobileMapFullscreen]);

  useEffect(() => {
    if (!isMobileMapFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMapFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isMobileMapFullscreen]);

  const mobileGuidance = useMemo(
    () =>
      getMobileBattleGuidance({
        snapshot,
        myPlayerIndex,
        isMyTurn,
        attackFromId,
        fortifyFromId: fortifyFrom,
        fortifyToId: fortifyTo,
        fortifyMax,
      }),
    [
      snapshot,
      myPlayerIndex,
      isMyTurn,
      attackFromId,
      fortifyFrom,
      fortifyTo,
      fortifyMax,
    ]
  );

  const mobileAckStateKey = useMemo(() => {
    if (!mobileMap || !isMyTurn || !mobileGuidance.ack) return null;
    const pending = snapshot.playing?.pendingCapture;
    if (pending) return null;
    const subPhase = snapshot.playing?.subPhase ?? "none";
    return `phase:${snapshot.phase}:${activeTurnIndex ?? "none"}:${subPhase}`;
  }, [activeTurnIndex, isMyTurn, mobileGuidance.ack, mobileMap, snapshot.phase, snapshot.playing]);

  useEffect(() => {
    if (!mobileAckStateKey) return;
    if (lastMobilePhaseAckKeyRef.current === mobileAckStateKey) return;
    lastMobilePhaseAckKeyRef.current = mobileAckStateKey;
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- open the acknowledgement once when the authoritative turn state changes */
    setActiveMobileAckKey(mobileAckStateKey);
  }, [mobileAckStateKey]);

  const acceptableTerritoryIds = useMemo(() => {
    if (myPlayerIndex === null || !isMyTurn) return new Set<string>();
    return computeAcceptableTerritoryIds({
      snapshot,
      myPlayerIndex,
      isMyTurn,
      attackFromId,
      fortifyFrom,
    });
  }, [snapshot, isMyTurn, myPlayerIndex, attackFromId, fortifyFrom]);

  const onTerritoryClick = useCallback(
    (tid: string) => {
      const { phase, setup, territoryState } = snapshot;

      if (phase === "setupClaim" && setup && isMyTurn) {
        const o = territoryState[tid]?.ownerIndex ?? -1;
        if (o >= 0 && o !== myPlayerIndex) return;
        if (o === -1) {
          send(socketRef, { type: "claimTerritory", territoryId: tid, count: 1 });
          setSelectedId(tid);
          return;
        }
        send(socketRef, { type: "claimTerritory", territoryId: tid });
        return;
      }
      if (phase === "setupDeploy" && setup && isMyTurn) {
        send(socketRef, { type: "placeSetupArmy", territoryId: tid });
        return;
      }

      if (phase !== "playing" || !playing) return;
      if (!isMyTurn) return;

      if (playing.pendingCapture) return;

      if (playing.subPhase === "spin") return;

      if (playing.subPhase === "reinforce" && playing.reinforcementsRemaining > 0) {
        const owner = territoryState[tid]?.ownerIndex;
        if (owner === myPlayerIndex) {
          if (mobileMap) {
            setMobileReinforceTargetId(tid);
            setMobileReinforceAmount(1);
            setSelectedId(tid);
            return;
          }
          send(socketRef, { type: "deployReinforcement", territoryId: tid, count: 1 });
        }
        return;
      }

      if (playing.subPhase === "attack") {
        if (!attackFromId) {
          const owner = territoryState[tid]?.ownerIndex;
          const armies = territoryState[tid]?.armies ?? 0;
          if (owner === myPlayerIndex && armies >= 2) {
            const meta = TERRITORY_BY_ID[tid];
            const canTarget = meta?.adjacency.some((adj) => {
              const o = territoryState[adj]?.ownerIndex ?? -1;
              return o === -1 || (o >= 0 && o !== myPlayerIndex);
            });
            if (canTarget) {
              setAttackFromId(tid);
              setSelectedId(tid);
            }
          }
          return;
        }
        if (attackFromId === tid) {
          setAttackFromId(null);
          setSelectedId(null);
          return;
        }
        const clickedOwner = territoryState[tid]?.ownerIndex;
        const clickedArmies = territoryState[tid]?.armies ?? 0;
        if (clickedOwner === myPlayerIndex) {
          if (clickedArmies >= 2) {
            const clickedMeta = TERRITORY_BY_ID[tid];
            const canTarget = clickedMeta?.adjacency.some((adj) => {
              const o = territoryState[adj]?.ownerIndex ?? -1;
              return o === -1 || (o >= 0 && o !== myPlayerIndex);
            });
            if (canTarget) {
              setAttackFromId(tid);
              setSelectedId(tid);
            }
          }
          return;
        }
        const fromMeta = TERRITORY_BY_ID[attackFromId];
        if (!fromMeta?.adjacency.includes(tid)) return;
        const toOwner = territoryState[tid]?.ownerIndex ?? -1;
        if (toOwner === myPlayerIndex) return;
        if (toOwner !== -1 && (territoryState[tid]?.armies ?? 0) < 1) return;

        if (attackUseTurbo) {
          send(socketRef, { type: "turboAttack", fromTerritoryId: attackFromId, toTerritoryId: tid });
        } else {
          send(socketRef, { type: "attack", fromTerritoryId: attackFromId, toTerritoryId: tid });
        }
        setAttackFromId(null);
        setSelectedId(null);
        return;
      }

      if (playing.subPhase === "fortify") {
        if (!fortifyFrom) {
          const owner = territoryState[tid]?.ownerIndex;
          const armies = territoryState[tid]?.armies ?? 0;
          if (owner === myPlayerIndex && armies >= 2) {
            setFortifyFrom(tid);
            setSelectedId(tid);
          }
          return;
        }
        if (fortifyFrom === tid) {
          setFortifyFrom(null);
          setFortifyTo(null);
          return;
        }
        const owner = territoryState[tid]?.ownerIndex;
        if (owner === myPlayerIndex) {
          setFortifyTo(tid);
          setSelectedId(tid);
        }
      }
    },
    [
      attackFromId,
      attackUseTurbo,
      fortifyFrom,
      isMyTurn,
      mobileMap,
      myPlayerIndex,
      playing,
      snapshot,
      socketRef,
    ]
  );

  const combatOverlayKey = snapshot.lastCombat
    ? `${snapshot.revision}-${snapshot.lastCombat.fromTerritoryId}-${snapshot.lastCombat.result}`
    : "none";

  const combatFeedbackId = useMemo(() => {
    const lc = snapshot.lastCombat;
    if (!lc || lc.attackerRolls.length === 0) return null;
    if (lc.attackerPlayerIndex === undefined || lc.defenderPlayerIndex === undefined) return null;
    return `${snapshot.revision}-${lc.fromTerritoryId}-${lc.toTerritoryId}-${lc.attackerLoss}-${lc.defenderLoss}-${String(lc.captured)}`;
  }, [snapshot.revision, snapshot.lastCombat]);

  const battleFeedbackDelayMs = useMemo(() => {
    const lc = snapshot.lastCombat;
    if (!lc || lc.attackerRolls.length === 0) return 0;
    return combatDiceFeedbackDelayMs(lc, prefersReducedMotion);
  }, [snapshot.lastCombat, prefersReducedMotion]);

  const mobileCapturePromptDelayMs = useMemo(() => {
    const lc = snapshot.lastCombat;
    if (!mobileMap || !pendingCapture) return 0;
    if (lc?.fromTerritoryId === pendingCapture.fromTerritoryId && lc.toTerritoryId === pendingCapture.toTerritoryId) {
      if (lc.attackerRolls.length === 0) return 0;
      return combatDiceFeedbackDelayMs(lc, prefersReducedMotion) + MOBILE_CAPTURE_PROMPT_BUFFER_MS;
    }
    return MOBILE_CAPTURE_DEFAULT_DICE_WAIT_MS;
  }, [mobileMap, pendingCapture, snapshot.lastCombat, prefersReducedMotion]);

  useEffect(() => {
    if (!mobileMap || !pendingCapture || !isMyTurn) {
      return;
    }

    if (mobileCapturePromptDelayMs <= 0) {
      queueMicrotask(() => setMobileCapturePromptReadyKey(pendingCapturePromptKey));
      return;
    }

    const timer = window.setTimeout(() => {
      setMobileCapturePromptReadyKey(pendingCapturePromptKey);
    }, mobileCapturePromptDelayMs);

    return () => window.clearTimeout(timer);
  }, [isMyTurn, mobileCapturePromptDelayMs, mobileMap, pendingCapture, pendingCapturePromptKey]);

  const lastShakeCombatId = useRef<string | null>(null);

  useEffect(() => {
    if (!combatFeedbackId || !snapshot.lastCombat) {
      lastShakeCombatId.current = null;
      return;
    }
    const o = localBattleOutcome(snapshot.lastCombat, myPlayerIndex);
    if (o === "none" || o === "win") return;
    if (prefersReducedMotion === true) return;
    if (lastShakeCombatId.current === combatFeedbackId) return;
    lastShakeCombatId.current = combatFeedbackId;

    const delayMs = battleFeedbackDelayMs;

    const runShake = () => {
      void battleShakeControls.set({ x: 0, y: 0 });
      if (o === "tie") {
        void battleShakeControls.start({
          x: [0, -5, 5, -3, 3, 0],
          y: [0, 3, -3, 0],
          transition: { duration: 0.34, ease: "easeOut" },
        });
      } else {
        void battleShakeControls.start({
          x: [0, -11, 11, -7, 7, 0],
          y: [0, 7, -7, 4, -4, 0],
          transition: { duration: 0.4, ease: "easeOut" },
        });
      }
    };

    let timer: number | undefined;
    if (delayMs <= 0) {
      runShake();
    } else {
      timer = window.setTimeout(runShake, delayMs);
    }
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      lastShakeCombatId.current = null;
    };
  }, [
    combatFeedbackId,
    snapshot.lastCombat,
    myPlayerIndex,
    prefersReducedMotion,
    battleShakeControls,
    battleFeedbackDelayMs,
  ]);

  const battleOutcome = localBattleOutcome(snapshot.lastCombat, myPlayerIndex);
  const mobileReinforceMax =
    mobileMap && playing?.subPhase === "reinforce" && isMyTurn
      ? Math.max(0, playing.reinforcementsRemaining)
      : 0;
  const mobileReinforceTarget =
    mobileReinforceTargetId && snapshot.territoryState[mobileReinforceTargetId]?.ownerIndex === myPlayerIndex
      ? TERRITORY_BY_ID[mobileReinforceTargetId]
      : undefined;
  const showMobileReinforceDialog = Boolean(mobileReinforceTarget && mobileReinforceMax > 0);
  const showMobileCaptureDialog = Boolean(
    mobileMap &&
      pendingCapture &&
      isMyTurn &&
      mobileCapturePromptReadyKey === pendingCapturePromptKey &&
      dismissedMobileCaptureKey !== pendingCaptureKey
  );
  const showMobileFortifyDialog = Boolean(
    mobileMap &&
      playing?.subPhase === "fortify" &&
      isMyTurn &&
      fortifyFrom &&
      fortifyTo &&
      fortifyMax > 0
  );

  const fortifyExecuteButton =
    !mobileMap && playing?.subPhase === "fortify" && isMyTurn && fortifyFrom && fortifyTo && fortifyMax > 0 ? (
      <button
        type="button"
        onClick={() => {
          send(socketRef, {
            type: "fortify",
            fromTerritoryId: fortifyFrom,
            toTerritoryId: fortifyTo,
            count: Math.min(fortifyAmount, fortifyMax),
          });
          setFortifyFrom(null);
          setFortifyTo(null);
        }}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-violet-400/40 bg-violet-500/20 px-5 text-sm font-semibold text-violet-50 shadow-lg shadow-violet-950/30 transition hover:bg-violet-500/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400/50 md:min-h-11 md:w-auto md:text-sm"
      >
        Execute fortify · {Math.min(fortifyAmount, fortifyMax)} armies
      </button>
    ) : null;

  const mapProps = {
    snapshot,
    activeTurnIndex,
    myPlayerIndex,
    selectedTerritoryId: selectedId,
    attackFromId,
    fortifyFromId: fortifyFrom,
    acceptableTerritoryIds,
    mapHint: mobileMap ? mobileGuidance.mapHint : undefined,
    onTerritoryClick,
    mobileHorizontalScroll: mobileMap,
    mobileFullscreen: isMobileMapFullscreen,
    joinBottomWithPanel: Boolean(isMobileMapFullscreen),
  } as const;

  const gameHud = (
    <GameHUD
      snapshot={snapshot}
      myPlayerIndex={myPlayerIndex}
      send={(msg) => send(socketRef, msg)}
      fortifyAmount={fortifyAmount}
      onFortifyAmountChange={setFortifyAmount}
      fortifyMax={fortifyMax}
      fortifyFromId={fortifyFrom}
      attackUseTurbo={attackUseTurbo}
      onAttackUseTurboChange={setAttackUseTurbo}
      captureArmies={captureArmies}
      onCaptureArmiesChange={handleCaptureArmiesChange}
      embedded={mobileMap}
      suppressCaptureControls={mobileMap}
      suppressFortifyControls={mobileMap}
      suppressPhaseAdvanceControls={isMobileMapFullscreen}
    />
  );
  const mobileFullscreenPhaseAdvanceButton =
    isMobileMapFullscreen && isMyTurn && playing?.subPhase === "attack" && !playing.pendingCapture ? (
      <button
        type="button"
        onClick={() => {
          setAttackFromId(null);
          setSelectedId(null);
          send(socketRef, { type: "endAttacks" });
        }}
        className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/45 bg-amber-400/20 px-3 text-xs font-black text-amber-50 shadow-lg shadow-amber-950/30 backdrop-blur-md transition hover:bg-amber-400/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
      >
        End attacks
      </button>
    ) : isMobileMapFullscreen && isMyTurn && playing?.subPhase === "fortify" ? (
      <button
        type="button"
        onClick={() => {
          setFortifyFrom(null);
          setFortifyTo(null);
          send(socketRef, { type: "endFortify" });
        }}
        className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/45 bg-emerald-400/20 px-3 text-xs font-black text-emerald-50 shadow-lg shadow-emerald-950/30 backdrop-blur-md transition hover:bg-emerald-400/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-300"
      >
        End turn
      </button>
    ) : null;
  const mobileCaptureReopenButton =
    mobileMap && pendingCapture && isMyTurn && dismissedMobileCaptureKey === pendingCaptureKey ? (
      <button
        type="button"
        onClick={() => setDismissedMobileCaptureKey(null)}
        className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-rose-400/45 bg-rose-500/20 px-5 text-sm font-bold text-rose-50 shadow-md shadow-rose-950/30 transition hover:bg-rose-500/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-400/50"
      >
        Open troop commitment
      </button>
    ) : null;

  return (
    <>
      {combatFeedbackId && battleOutcome === "lose" && prefersReducedMotion !== true && (
        <motion.div
          key={combatFeedbackId}
          aria-hidden
          className="pointer-events-none fixed inset-0 z-40 bg-red-600/25"
          initial={{ opacity: 0 }}
          animate={{ opacity: [0, 0.92, 0] }}
          transition={{
            delay: battleFeedbackDelayMs / 1000,
            duration: 0.48,
            times: [0, 0.12, 1],
            ease: "easeOut",
          }}
        />
      )}
      <motion.div
        className="flex flex-col gap-5 md:gap-6"
        animate={battleShakeControls}
        initial={{ x: 0, y: 0 }}
      >
      <div className="relative overflow-hidden rounded-3xl border border-white/[0.07] bg-slate-950/35 p-4 shadow-[0_24px_60px_-28px_rgba(0,0,0,0.65)] ring-1 ring-white/[0.04] backdrop-blur-md md:p-6">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: `linear-gradient(rgba(148,163,184,0.4) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.4) 1px, transparent 1px)`,
            backgroundSize: "20px 20px",
          }}
          aria-hidden
        />
        <div className="relative flex flex-col gap-5 md:gap-6">
          {mobileMap ? (
            <>
              {isMobileMapFullscreen ? (
                <div
                  className="w-full"
                  style={{ minHeight: "min(100dvh, 900px)" }}
                  aria-hidden
                />
              ) : null}
              {isMobileMapFullscreen && portalReady
                ? createPortal(
                    <div
                      className="fixed inset-0 z-[45] flex min-h-[100dvh] flex-col bg-slate-950 pt-[env(safe-area-inset-top)]"
                      role="dialog"
                      aria-modal="true"
                      aria-label="Fullscreen map"
                    >
                      <div className="relative flex min-h-0 w-full flex-1 flex-col overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setMobileMapFullscreen(false)}
                          className="pointer-events-auto absolute right-[max(0.5rem,env(safe-area-inset-right))] top-[max(0.5rem,env(safe-area-inset-top))] z-[50] inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-slate-950/90 text-cyan-300 shadow-lg backdrop-blur-md transition hover:bg-slate-900/95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400/50"
                          aria-pressed
                          aria-label="Exit fullscreen map"
                        >
                          <Minimize2 className="h-5 w-5" strokeWidth={2} aria-hidden />
                        </button>
                        <div className="min-h-0 w-full flex-1">
                          <RiskBoardMap {...mapProps} />
                        </div>
                        <MobileBattleDock
                          snapshot={snapshot}
                          myPlayerIndex={myPlayerIndex}
                          guidance={mobileGuidance}
                          overlayMap={false}
                          tabAction={mobileFullscreenPhaseAdvanceButton}
                          manualExpandOnly
                        >
                          {gameHud}
                          {mobileCaptureReopenButton}
                          {fortifyExecuteButton}
                        </MobileBattleDock>
                      </div>
                    </div>,
                    document.body
                  )
                : null}
              {!isMobileMapFullscreen ? (
                <div className="relative w-full">
                  <div className="relative w-full">
                    <button
                      type="button"
                      onClick={() => setMobileMapFullscreen(true)}
                      className="pointer-events-auto absolute right-2 top-2 z-[50] inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-slate-950/90 text-cyan-300 shadow-lg backdrop-blur-md transition hover:bg-slate-900/95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400/50"
                      aria-pressed={false}
                      aria-label="Fullscreen map"
                    >
                      <Maximize2 className="h-5 w-5" strokeWidth={2} aria-hidden />
                    </button>
                    <div className="w-full">
                      <RiskBoardMap
                        {...mapProps}
                        mobileFullscreen={false}
                        joinBottomWithPanel={false}
                      />
                    </div>
                    <MobileBattleDock snapshot={snapshot} myPlayerIndex={myPlayerIndex} guidance={mobileGuidance}>
                      {gameHud}
                      {mobileCaptureReopenButton}
                      {fortifyExecuteButton}
                    </MobileBattleDock>
                  </div>
                </div>
              ) : null}
            </>
          ) : (
            <>
              <GameTurnBanner snapshot={snapshot} myPlayerIndex={myPlayerIndex} />
              {gameHud}
              {fortifyExecuteButton}
              <RiskBoardMap {...mapProps} />
            </>
          )}
        </div>
      </div>

      <MatchStatsPanel snapshot={snapshot} />

      <InGameSquadRoster
        snapshot={snapshot}
        myConnectionId={myConnectionId}
        pendingResumePlayerIndex={pendingResumePlayerIndex}
        socketRef={socketRef}
      />
      </motion.div>

      <CombatDiceOverlay key={combatOverlayKey} combat={suppressDiceOverlay ? null : snapshot.lastCombat} />
      {showMobileReinforceDialog && mobileReinforceTarget && (
        <MobileTroopSelectionDialog
          title={`Reinforce ${mobileReinforceTarget.name}`}
          subtitle={`Choose how many troops to place here. You have ${mobileReinforceMax} remaining.`}
          min={1}
          max={mobileReinforceMax}
          value={Math.min(Math.max(1, mobileReinforceAmount), mobileReinforceMax)}
          confirmLabel="Deploy troops"
          cancelLabel="Cancel"
          tone="amber"
          onValueChange={setMobileReinforceAmount}
          onCancel={() => {
            setMobileReinforceTargetId(null);
            setSelectedId(null);
          }}
          onConfirm={() => {
            send(socketRef, {
              type: "deployReinforcement",
              territoryId: mobileReinforceTarget.id,
              count: Math.min(Math.max(1, mobileReinforceAmount), mobileReinforceMax),
            });
            setMobileReinforceTargetId(null);
            setSelectedId(null);
          }}
        />
      )}
      {showMobileCaptureDialog && pendingCapture && (
        <MobileTroopSelectionDialog
          title="Troop commitment"
          subtitle={`Move armies onto the captured territory. Allowed range: ${pendingCapture.minMove}-${pendingCapture.maxMove}.`}
          min={pendingCapture.minMove}
          max={pendingCapture.maxMove}
          value={captureArmies}
          confirmLabel="Confirm move"
          cancelLabel="Review map"
          tone="rose"
          onValueChange={handleCaptureArmiesChange}
          onCancel={() => setDismissedMobileCaptureKey(pendingCaptureKey)}
          onConfirm={() => {
            send(socketRef, {
              type: "confirmCaptureMove",
              fromTerritoryId: pendingCapture.fromTerritoryId,
              toTerritoryId: pendingCapture.toTerritoryId,
              count: Math.min(Math.max(captureArmies, pendingCapture.minMove), pendingCapture.maxMove),
            });
            setDismissedMobileCaptureKey(null);
          }}
        />
      )}
      {showMobileFortifyDialog && fortifyFrom && fortifyTo && (
        <MobileTroopSelectionDialog
          title="Fortify move"
          subtitle="Choose how many armies to move. All means every movable army, leaving one behind."
          min={1}
          max={fortifyMax}
          value={Math.min(Math.max(1, fortifyAmount), fortifyMax)}
          confirmLabel="Execute fortify"
          cancelLabel="Change target"
          tone="violet"
          onValueChange={setFortifyAmount}
          onCancel={() => {
            setFortifyTo(null);
            setSelectedId(fortifyFrom);
          }}
          onConfirm={() => {
            send(socketRef, {
              type: "fortify",
              fromTerritoryId: fortifyFrom,
              toTerritoryId: fortifyTo,
              count: Math.min(Math.max(1, fortifyAmount), fortifyMax),
            });
            setFortifyFrom(null);
            setFortifyTo(null);
          }}
        />
      )}
      {mobileMap && mobileGuidance.ack && activeMobileAckKey === mobileAckStateKey && (
        <MobileTurnAckDialog ack={mobileGuidance.ack} onDismiss={() => setActiveMobileAckKey(null)} />
      )}
    </>
  );
}

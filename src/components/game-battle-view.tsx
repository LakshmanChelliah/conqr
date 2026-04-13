"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type PartySocket from "partysocket";
import { Maximize2, Minimize2 } from "lucide-react";
import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { CombatDiceOverlay } from "@/components/CombatDiceOverlay";
import { GameTurnBanner } from "@/components/game-turn-banner";
import { GameHUD } from "@/components/GameHUD";
import { MobileBattleDock } from "@/components/mobile-battle-dock";
import { InGameSquadRoster } from "@/components/in-game-squad-roster";
import { MatchStatsPanel } from "@/components/match-stats-panel";
import { RiskBoardMap } from "@/components/RiskBoardMap";
import { TERRITORY_BY_ID } from "@/data/risk-board";
import { useMobileMapLayout } from "@/hooks/use-mobile-map";
import { combatDiceFeedbackDelayMs } from "@/lib/combat-dice-timing";
import { localBattleOutcome } from "@/lib/combat-outcome";
import { computeAcceptableTerritoryIds } from "@/lib/map-acceptable-inputs";
import { getMobileBattleGuidance } from "@/lib/mobile-battle-guidance";
import type { ClientToServerMessage, RoomSnapshot } from "@/types/game-room";

type Props = {
  snapshot: RoomSnapshot;
  myConnectionId: string | null;
  /** While reconnecting, connection id is empty on the seat — match by stable seat index from stored resume meta. */
  pendingResumePlayerIndex?: number | null;
  socketRef: React.RefObject<PartySocket | null>;
  /** When true, hide the combat dice overlay (e.g. game-over modal is taking focus). */
  suppressDiceOverlay?: boolean;
};

function send(socketRef: React.RefObject<PartySocket | null>, msg: ClientToServerMessage) {
  const s = socketRef.current;
  if (!s || s.readyState !== WebSocket.OPEN) return;
  s.send(JSON.stringify(msg));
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
  const [portalReady, setPortalReady] = useState(false);
  useLayoutEffect(() => {
    setPortalReady(true);
  }, []);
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
  }, [snapshot.players, myConnectionId, pendingResumePlayerIndex, snapshot.revision]);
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
  const [captureArmies, setCaptureArmies] = useState(1);

  const playing = snapshot.playing;
  /** Must not depend on `playing` — it is undefined during setup. */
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
  }, [playing?.subPhase, fortifyFrom, snapshot.territoryState, snapshot.revision]);

  useEffect(() => {
    if (playing?.subPhase !== "fortify" || fortifyMax <= 0) return;
    queueMicrotask(() => {
      setFortifyAmount((a) => Math.min(Math.max(1, a), fortifyMax));
    });
  }, [fortifyMax, playing?.subPhase, fortifyFrom, snapshot.revision]);

  const pendingCapture = snapshot.playing?.pendingCapture;
  useEffect(() => {
    if (!pendingCapture) {
      setCaptureArmies(1);
      return;
    }
    setCaptureArmies(pendingCapture.minMove);
  }, [pendingCapture?.fromTerritoryId, pendingCapture?.toTerritoryId]);

  useEffect(() => {
    if (!mobileMap || !mobileMapFullscreen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileMap, mobileMapFullscreen]);

  useEffect(() => {
    if (!mobileMap) setMobileMapFullscreen(false);
  }, [mobileMap]);

  useEffect(() => {
    if (!mobileMap || !mobileMapFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMapFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileMap, mobileMapFullscreen]);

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
          if (owner === myPlayerIndex) {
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
      canControl,
      fortifyFrom,
      isMyTurn,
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

  const fortifyExecuteButton =
    playing?.subPhase === "fortify" && isMyTurn && fortifyFrom && fortifyTo && fortifyMax > 0 ? (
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
    acceptableTerritoryIds,
    onTerritoryClick,
    mobileHorizontalScroll: mobileMap,
    mobileFullscreen: mobileMap && mobileMapFullscreen,
    joinBottomWithPanel: Boolean(mobileMap && mobileMapFullscreen),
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
      onCaptureArmiesChange={setCaptureArmies}
      embedded={mobileMap}
    />
  );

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
              {mobileMapFullscreen ? (
                <div
                  className="w-full"
                  style={{ minHeight: "min(100dvh, 900px)" }}
                  aria-hidden
                />
              ) : null}
              {mobileMapFullscreen && portalReady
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
                        >
                          {gameHud}
                          {fortifyExecuteButton}
                        </MobileBattleDock>
                      </div>
                    </div>,
                    document.body
                  )
                : null}
              {!mobileMapFullscreen ? (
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
    </>
  );
}

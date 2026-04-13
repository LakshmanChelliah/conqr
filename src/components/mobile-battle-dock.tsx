"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useReducedMotion } from "framer-motion";
import type { PlayingSubPhase, RoomSnapshot } from "@/types/game-room";

function dockTurnSummary(snapshot: RoomSnapshot, myPlayerIndex: number | null): {
  kicker: string;
  headline: string;
  myTurn: boolean;
} | null {
  const { phase, playing, setup } = snapshot;
  if (phase === "ended") {
    return { kicker: "After action", headline: "Debrief", myTurn: false };
  }
  if (phase !== "setupClaim" && phase !== "setupDeploy" && phase !== "playing") {
    return null;
  }
  const activeIdx = setup?.activePlayerIndex ?? playing?.activePlayerIndex;
  const myRow =
    typeof myPlayerIndex === "number" ? snapshot.players[myPlayerIndex] : undefined;
  const isMyTurn =
    myRow?.status === "active" &&
    myPlayerIndex !== null &&
    typeof activeIdx === "number" &&
    activeIdx === myPlayerIndex;
  const activePlayer =
    typeof activeIdx === "number" ? snapshot.players[activeIdx] : undefined;
  const activeLabel = activePlayer?.displayName?.trim() || `Player ${(activeIdx ?? 0) + 1}`;

  if (myPlayerIndex === null) {
    return { kicker: "Observer", headline: "Spectating", myTurn: false };
  }
  return {
    kicker: isMyTurn ? "Action required" : "Waiting",
    headline: isMyTurn ? "Your turn" : `${activeLabel}'s turn`,
    myTurn: isMyTurn,
  };
}

type Props = {
  snapshot: RoomSnapshot;
  myPlayerIndex: number | null;
  guidance: { title: string; subtitle: string };
  children: React.ReactNode;
  /**
   * When false (e.g. mobile map fullscreen), the dock sits in normal layout below the map
   * instead of overlaying it — more usable map area on small screens.
   */
  overlayMap?: boolean;
};

const COLLAPSE_DRAG_PX = 52;
/** Long enough to read troop counts and short coach copy before the sheet collapses. */
const AUTO_HIDE_MS = 3200;

function isActivePlayerMyTurn(snapshot: RoomSnapshot, myPlayerIndex: number | null): boolean {
  const activeIdx = snapshot.setup?.activePlayerIndex ?? snapshot.playing?.activePlayerIndex;
  const myRow =
    typeof myPlayerIndex === "number" ? snapshot.players[myPlayerIndex] : undefined;
  return (
    myRow?.status === "active" &&
    myPlayerIndex !== null &&
    typeof activeIdx === "number" &&
    activeIdx === myPlayerIndex
  );
}

/**
 * Bottom sheet over the map on narrow viewports — instructions + interactive HUD.
 * On each server snapshot (`revision`), the panel opens briefly then auto-hides unless the user dismisses it first.
 * If the user opens the tab from collapsed, auto-hide is disabled until they close it (tab or drag),
 * except right after the bonus spin resolves (`lastSpinBonus` appears — tab pops briefly).
 * Reinforce: auto-tab only for your **full initial grant** (before any placement). Setup: auto-tab **once** for the whole setup phase (first opportunity), not every setup turn.
 * While troop commitment (pending capture) is active on your turn, stays expanded until you confirm — no auto-hide or manual minimize.
 */
export function MobileBattleDock({
  snapshot,
  myPlayerIndex,
  guidance,
  children,
  overlayMap = true,
}: Props) {
  const turn = dockTurnSummary(snapshot, myPlayerIndex);
  const [expanded, setExpanded] = useState(true);
  const prefersReducedMotion = useReducedMotion();

  const activeTroopCommitment =
    !!snapshot.playing?.pendingCapture && isActivePlayerMyTurn(snapshot, myPlayerIndex);

  const autoHideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Remaining count when reinforce subPhase began — auto-tab only while still equal (full initial grant). */
  const reinforceInitialRemRef = useRef<number | null>(null);
  /** After the first auto-tab during setup (claim/deploy), do not pop again until setup ends. */
  const setupIntroShownRef = useRef(false);
  /** User tapped the tab to expand from collapsed — no auto-hide until they close it. */
  const manuallyExpandedRef = useRef(false);
  /**
   * Last `playing.lastSpinBonus` from the previous effect cleanup — when it was undefined and
   * the snapshot now has a bonus, the wheel just resolved → force auto tab (cleanup order alone
   * for subPhase spin→reinforce was unreliable).
   */
  const lastSpinBonusSeenRef = useRef<number | undefined>(undefined);
  /** When subPhase jumps (e.g. reinforce→attack), clear manual-expand so the next hint can auto-open + auto-hide. */
  const prevPlayingSubPhaseRef = useRef<PlayingSubPhase | undefined>(undefined);

  const clearAutoHideTimer = useCallback(() => {
    if (autoHideTimerRef.current !== null) {
      clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = null;
    }
  }, []);

  const scheduleAutoHide = useCallback(() => {
    clearAutoHideTimer();
    autoHideTimerRef.current = setTimeout(() => {
      autoHideTimerRef.current = null;
      manuallyExpandedRef.current = false;
      setExpanded(false);
    }, AUTO_HIDE_MS);
  }, [clearAutoHideTimer]);

  /** Every authoritative state change: show tab + auto-hide; reinforce/setup guards; troop commitment pinned open. */
  useEffect(() => {
    const pl = snapshot.playing;
    const phase = snapshot.phase;
    const myTurn = isActivePlayerMyTurn(snapshot, myPlayerIndex);
    const sub = pl?.subPhase;
    const prevSub = prevPlayingSubPhaseRef.current;
    prevPlayingSubPhaseRef.current = sub;
    if (
      myTurn &&
      ((prevSub === "reinforce" && sub === "attack") || (prevSub === "spin" && sub === "reinforce"))
    ) {
      manuallyExpandedRef.current = false;
    }
    const bonusNow = pl?.lastSpinBonus;
    const prevBonus = lastSpinBonusSeenRef.current;

    /** Wheel just resolved: bonus appears on first reinforce snapshot — allow auto tab even if manual mode during spin. */
    if (
      phase === "playing" &&
      sub === "reinforce" &&
      myTurn &&
      bonusNow !== undefined &&
      prevBonus === undefined
    ) {
      manuallyExpandedRef.current = false;
    }

    const cleanup = () => {
      clearAutoHideTimer();
      lastSpinBonusSeenRef.current = bonusNow;
    };

    if (phase !== "setupClaim" && phase !== "setupDeploy") {
      setupIntroShownRef.current = false;
    }

    if (pl?.subPhase === "reinforce") {
      if (myTurn) {
        if (reinforceInitialRemRef.current === null) {
          reinforceInitialRemRef.current = pl.reinforcementsRemaining;
        }
      } else {
        reinforceInitialRemRef.current = null;
      }
    } else {
      reinforceInitialRemRef.current = null;
    }

    if (activeTroopCommitment) {
      clearAutoHideTimer();
      manuallyExpandedRef.current = false;
      /* eslint-disable-next-line react-hooks/set-state-in-effect -- pin open until capture confirmed */
      setExpanded(true);
      return () => cleanup();
    }

    const skipAfterReinforcePlacement =
      myTurn &&
      pl?.subPhase === "reinforce" &&
      reinforceInitialRemRef.current !== null &&
      pl.reinforcementsRemaining < reinforceInitialRemRef.current;

    const skipSetupRepeatIntro =
      (phase === "setupClaim" || phase === "setupDeploy") && setupIntroShownRef.current;

    if (skipAfterReinforcePlacement || skipSetupRepeatIntro) {
      return () => cleanup();
    }

    if (manuallyExpandedRef.current) {
      return () => cleanup();
    }

    setExpanded(true);
    scheduleAutoHide();
    if (phase === "setupClaim" || phase === "setupDeploy") {
      setupIntroShownRef.current = true;
    }
    return () => cleanup();
  }, [snapshot, myPlayerIndex, scheduleAutoHide, clearAutoHideTimer, activeTroopCommitment]);

  const suppressClickRef = useRef(false);
  const dragRef = useRef<{
    pointerId: number | null;
    startY: number;
    moved: boolean;
  }>({ pointerId: null, startY: 0, moved: false });

  const onHandlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (!expanded) return;
      dragRef.current = {
        pointerId: e.pointerId,
        startY: e.clientY,
        moved: false,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    [expanded]
  );

  const onHandlePointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (dragRef.current.pointerId !== e.pointerId || !expanded) return;
      const dy = e.clientY - dragRef.current.startY;
      if (dy > 8) dragRef.current.moved = true;
      if (dy > COLLAPSE_DRAG_PX) {
        if (activeTroopCommitment) return;
        clearAutoHideTimer();
        manuallyExpandedRef.current = false;
        setExpanded(false);
        suppressClickRef.current = true;
        dragRef.current.pointerId = null;
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      }
    },
    [expanded, clearAutoHideTimer, activeTroopCommitment]
  );

  const onHandlePointerUp = useCallback((e: React.PointerEvent) => {
    if (dragRef.current.pointerId !== e.pointerId) return;
    dragRef.current.pointerId = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  }, []);

  const onTabClick = useCallback(() => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (dragRef.current.moved) {
      dragRef.current.moved = false;
      return;
    }
    setExpanded((v) => {
      const next = !v;
      if (activeTroopCommitment && v && !next) {
        return v;
      }
      if (v && !next) {
        clearAutoHideTimer();
        manuallyExpandedRef.current = false;
      } else if (!v && next) {
        clearAutoHideTimer();
        manuallyExpandedRef.current = true;
      }
      return next;
    });
  }, [clearAutoHideTimer, activeTroopCommitment]);

  const transitionClass = prefersReducedMotion ? "" : "transition-[grid-template-rows] duration-300 ease-out";

  return (
    <div
      className={[
        "pointer-events-none z-[35] border-t border-white/10 bg-gradient-to-t from-slate-950 via-slate-950/98 to-slate-950/85 px-3 pt-2 shadow-[0_-12px_40px_rgba(0,0,0,0.55)] backdrop-blur-md",
        overlayMap
          ? "absolute bottom-0 left-0 right-0 rounded-b-2xl max-md:rounded-b-2xl"
          : "relative mt-auto w-full shrink-0 rounded-none border-x-0",
      ].join(" ")}
      style={{ paddingBottom: "max(0.5rem, env(safe-area-inset-bottom))" }}
    >
      <div className="pointer-events-auto overflow-hidden rounded-xl border border-white/[0.06] bg-slate-950/90 shadow-inner shadow-black/40">
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={
            activeTroopCommitment
              ? "Troop commitment — confirm how many armies to move"
              : expanded
                ? "Minimize battle controls"
                : "Show battle controls"
          }
          className="flex w-full touch-none select-none items-center gap-2 border-b border-white/[0.06] px-2 py-2.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/40 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
          onPointerDown={expanded ? onHandlePointerDown : undefined}
          onPointerMove={expanded ? onHandlePointerMove : undefined}
          onPointerUp={expanded ? onHandlePointerUp : undefined}
          onClick={onTabClick}
        >
          <span className="mx-1 h-1 w-10 shrink-0 rounded-full bg-white/25" aria-hidden />
          <span className="min-w-0 flex-1">
            {turn?.myTurn ? (
              <>
                <p className="text-base font-bold tracking-tight text-emerald-300">Your turn</p>
                <p className="mt-0.5 truncate text-sm font-medium text-cyan-100/90">{guidance.title}</p>
              </>
            ) : (
              <>
                <p className="truncate text-sm font-semibold text-cyan-100/95">{guidance.title}</p>
                {turn && (
                  <p className="truncate font-mono text-[10px] uppercase tracking-[0.18em] text-slate-500">
                    {turn.kicker} · {turn.headline}
                  </p>
                )}
              </>
            )}
          </span>
          {expanded ? (
            <ChevronDown className="h-5 w-5 shrink-0 text-slate-400" aria-hidden />
          ) : (
            <ChevronUp className="h-5 w-5 shrink-0 text-cyan-400/90" aria-hidden />
          )}
        </button>

        <div className={`grid ${transitionClass} ${expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
          <div className="min-h-0 overflow-hidden">
            <div
              className={`max-h-[min(52vh,28rem)] overflow-y-auto overscroll-contain p-3 pt-2 ${!expanded ? "pointer-events-none invisible" : ""}`}
              aria-hidden={!expanded}
            >
              {guidance.subtitle ? (
                <p className="mb-3 text-xs leading-relaxed text-slate-400">{guidance.subtitle}</p>
              ) : null}
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

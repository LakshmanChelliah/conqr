"use client";

import { Clock3, Crosshair } from "lucide-react";
import type { RoomSnapshot } from "@/types/game-room";

type Props = {
  snapshot: RoomSnapshot;
  myPlayerIndex: number | null;
};

/** Turn callout: kept above the map so instructions are visible first. */
export function GameTurnBanner({ snapshot, myPlayerIndex }: Props) {
  const { phase, playing, setup } = snapshot;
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
  const deployLeftSetup =
    (phase === "setupClaim" || phase === "setupDeploy") && setup && typeof activeIdx === "number"
      ? setup.deployRemaining[activeIdx]
      : undefined;

  if (phase !== "setupClaim" && phase !== "setupDeploy" && phase !== "playing") {
    return null;
  }

  return (
    <div
      className={`parchment-surface rounded-2xl px-4 py-4 md:px-5 md:py-5 ${
        isMyTurn
          ? "ring-2 ring-[color:var(--wax-emerald)]/55 ring-offset-2 ring-offset-[color:var(--parchment-bg)]"
          : ""
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-start gap-3">
        <div
          className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
            isMyTurn
              ? "border-[color:var(--wax-emerald)]/55 bg-[color:var(--wax-emerald)]/15 text-[color:var(--wax-emerald)]"
              : "border-[color:var(--wax-gold)]/55 bg-[color:var(--wax-gold)]/15 text-[color:var(--wax-gold)]"
          }`}
          aria-hidden
        >
          {isMyTurn ? <Crosshair className="h-5 w-5" /> : <Clock3 className="h-5 w-5" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[color:var(--ink-faint)] md:text-[10px]">
            {myPlayerIndex === null ? "Observer" : isMyTurn ? "Action required" : "Waiting"}
          </p>
          <p className="display-serif mt-1 text-xl font-bold tracking-tight text-[color:var(--ink-strong)] md:text-2xl">
            {isMyTurn ? "Your turn" : `${activeLabel}'s turn`}
          </p>
          {phase === "setupClaim" && typeof deployLeftSetup === "number" && (
            <p className="mt-2 text-base leading-relaxed text-[color:var(--ink-faint)] md:text-sm">
              {isMyTurn ? (
                <>
                  Placements left:{" "}
                  <span className="font-mono font-semibold text-[color:var(--wax-gold)]">{deployLeftSetup}</span>. Tap an{" "}
                  <span className="font-semibold text-[color:var(--ink-strong)]">unclaimed</span> region to claim with
                  +1 army, or tap{" "}
                  <span className="font-semibold text-[color:var(--wax-emerald)]">your</span> color to stack +1. Turn
                  passes after each placement.
                </>
              ) : (
                <>
                  {activeLabel} is placing ({deployLeftSetup} left for their seat). You only tap on your own turn.
                </>
              )}
            </p>
          )}
          {phase === "setupDeploy" && typeof deployLeftSetup === "number" && (
            <p className="mt-2 text-base leading-relaxed text-[color:var(--ink-faint)] md:text-sm">
              {isMyTurn ? (
                <>
                  Reinforcement reserves from your territory count and any full continents you control, same formula as
                  the main game. Place{" "}
                  <span className="font-mono font-semibold text-[color:var(--wax-gold)]">{deployLeftSetup}</span>{" "}
                  remaining (one tap = +1 on a region you own). Place your full pool before the next seat acts.
                </>
              ) : (
                <>
                  {activeLabel} is placing reserves ({deployLeftSetup} left). You only tap on your own turn.
                </>
              )}
            </p>
          )}
          {phase === "playing" && playing && (
            <>
              <p className="mt-2 font-mono text-base text-[color:var(--ink-faint)] md:text-sm">
                Seat P{(activeIdx ?? 0) + 1}
                {playing.subPhase === "spin" && (
                  <span className="text-[#5c2b66]"> · bonus spin</span>
                )}
                {playing.subPhase === "reinforce" && (
                  <span className="text-[color:var(--wax-gold)]"> · to place {playing.reinforcementsRemaining}</span>
                )}
                {playing.subPhase === "attack" && (
                  <span className="text-[color:var(--wax-red)]"> · attack phase</span>
                )}
                {playing.subPhase === "fortify" && (
                  <span className="text-[color:var(--wax-emerald)]"> · fortify</span>
                )}
              </p>
              {playing.subPhase === "spin" && (
                <p className="mt-2 text-base leading-relaxed text-[color:var(--ink-faint)] md:text-sm">
                  {isMyTurn
                    ? "You earned a bonus spin for capturing territory last turn. Spin the wheel, then place reinforcements."
                    : `${activeLabel} is taking their territory-capture bonus spin.`}
                </p>
              )}
              <p className="parchment-inset-card mt-2 rounded-lg px-3 py-2 text-xs leading-relaxed text-[color:var(--ink-faint)] md:text-[11px]">
                <span className="font-medium text-[color:var(--ink-strong)]">Turn flow:</span>{" "}
                <span className="text-[color:var(--ink-faint)]">
                  Reinforce → Attack → Fortify → End turn
                </span>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

"use client";

import { Clock3, Crosshair } from "lucide-react";
import type { RoomSnapshot } from "@/types/game-room";

type Props = {
  snapshot: RoomSnapshot;
  myPlayerIndex: number | null;
};

/** Turn callout — kept above the map so instructions are visible first. */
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
      className={`rounded-2xl border px-4 py-4 shadow-lg shadow-black/20 md:px-5 md:py-5 ${
        isMyTurn
          ? "border-emerald-400/35 bg-gradient-to-br from-emerald-500/15 via-emerald-950/20 to-slate-950/40 ring-1 ring-emerald-500/20"
          : "border-amber-500/25 bg-gradient-to-br from-amber-950/40 via-slate-950/50 to-slate-950/60 ring-1 ring-amber-500/10"
      }`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-start gap-3">
        <div
          className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
            isMyTurn
              ? "border-emerald-400/30 bg-emerald-500/15 text-emerald-300"
              : "border-amber-500/25 bg-amber-950/50 text-amber-200/90"
          }`}
          aria-hidden
        >
          {isMyTurn ? <Crosshair className="h-5 w-5" /> : <Clock3 className="h-5 w-5" />}
        </div>
        <div className="min-w-0 flex-1">
      <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-slate-400 md:text-[10px]">
        {myPlayerIndex === null ? "Observer" : isMyTurn ? "Action required" : "Waiting"}
      </p>
      <p className="mt-1 text-xl font-bold tracking-tight text-slate-50 md:text-2xl">
        {isMyTurn ? "Your turn" : `${activeLabel}'s turn`}
      </p>
      {phase === "setupClaim" && typeof deployLeftSetup === "number" && (
        <p className="mt-2 text-base leading-relaxed text-slate-300 md:text-sm">
          {isMyTurn ? (
            <>
              Placements left:{" "}
              <span className="font-mono font-semibold text-amber-200">{deployLeftSetup}</span>. Tap an{" "}
              <span className="font-semibold text-slate-200">unclaimed</span> region to claim with +1 army, or tap{" "}
              <span className="font-semibold text-cyan-200">your</span> color to stack +1. Turn passes after each
              placement.
            </>
          ) : (
            <>
              {activeLabel} is placing ({deployLeftSetup} left for their seat). You only tap on your own turn.
            </>
          )}
        </p>
      )}
      {phase === "setupDeploy" && typeof deployLeftSetup === "number" && (
        <p className="mt-2 text-base leading-relaxed text-slate-300 md:text-sm">
          {isMyTurn ? (
            <>
              Reinforcement reserves from your territory count and any full continents you control — same formula as
              the main game. Place{" "}
              <span className="font-mono font-semibold text-amber-200">{deployLeftSetup}</span> remaining (one tap = +1
              on a region you own). Place your full pool before the next seat acts.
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
          <p className="mt-2 font-mono text-base text-slate-400 md:text-sm">
            Seat P{(activeIdx ?? 0) + 1}
            {playing.subPhase === "spin" && (
              <span className="text-fuchsia-200/90"> · bonus spin</span>
            )}
            {playing.subPhase === "reinforce" && (
              <span className="text-amber-200/90"> · to place {playing.reinforcementsRemaining}</span>
            )}
            {playing.subPhase === "attack" && (
              <span className="text-rose-200/90"> · attack phase</span>
            )}
            {playing.subPhase === "fortify" && (
              <span className="text-emerald-200/90"> · fortify</span>
            )}
          </p>
          {playing.subPhase === "spin" && (
            <p className="mt-2 text-base leading-relaxed text-slate-300 md:text-sm">
              {isMyTurn
                ? "You earned a bonus spin for capturing territory last turn. Spin the wheel, then place reinforcements."
                : `${activeLabel} is taking their territory-capture bonus spin.`}
            </p>
          )}
          <p className="mt-2 rounded-lg border border-white/5 bg-black/20 px-3 py-2 text-xs leading-relaxed text-slate-500 md:text-[11px]">
            <span className="font-medium text-slate-400">Turn flow:</span>{" "}
            <span className="text-slate-500">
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

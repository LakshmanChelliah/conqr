"use client";

import { CircleSlash, Trophy } from "lucide-react";
import ConfettiExplosion from "react-confetti-explosion";
import type { RoomSnapshot } from "@/types/game-room";

type Props = {
  open: boolean;
  snapshot: RoomSnapshot;
  isHost: boolean;
  isConnectionOpen: boolean;
  viewerWon: boolean;
  winnerDisplayName: string | null;
  onPlayAgain: () => void;
  onDismiss: () => void;
};

export function GameOverModal({
  open,
  snapshot,
  isHost,
  isConnectionOpen,
  viewerWon,
  winnerDisplayName,
  onPlayAgain,
  onDismiss,
}: Props) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-title"
    >
      {viewerWon && (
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
          viewerWon
            ? "border border-cyan-500/30 shadow-[0_0_50px_-12px_rgba(34,211,238,0.25)]"
            : "border border-slate-600/35 shadow-[0_0_40px_-16px_rgba(0,0,0,0.55)]"
        }`}
      >
        <div className="relative flex flex-col">
          <div className="flex items-start gap-3">
            {viewerWon ? (
              <Trophy className="mt-0.5 h-6 w-6 shrink-0 text-amber-400" aria-hidden />
            ) : (
              <CircleSlash className="mt-0.5 h-6 w-6 shrink-0 text-slate-500" aria-hidden />
            )}
            <div className="min-w-0 flex-1">
              <p id="gameover-title" className="text-xl font-semibold text-slate-100 md:text-lg">
                {viewerWon ? "Mission complete" : "Game over"}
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
                onClick={onPlayAgain}
                disabled={!isConnectionOpen}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-emerald-500/45 bg-emerald-500/15 px-5 text-base font-semibold text-emerald-100 transition hover:bg-emerald-500/25 disabled:opacity-40 md:min-h-11 md:text-sm sm:w-auto"
              >
                Play again
              </button>
            ) : (
              <p className="text-base text-slate-500 md:text-sm">Waiting for host to return to lobby…</p>
            )}
            <button
              type="button"
              onClick={onDismiss}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-white/15 bg-white/5 px-5 text-base font-medium text-slate-200 transition hover:bg-white/10 md:min-h-11 md:text-sm sm:w-auto"
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

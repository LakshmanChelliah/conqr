"use client";

import { motion } from "framer-motion";
import { Play } from "lucide-react";
import type { PlayerPublic } from "@/types/game-room";

type Props = {
  players: PlayerPublic[];
  isConnectionOpen: boolean;
  onStartGame: () => void;
};

export function HostLaunchPanel({ players, isConnectionOpen, onStartGame }: Props) {
  const readyCount = players.filter((p) => p.profileApplied).length;
  const total = players.length;
  const allReady = total > 0 && players.every((p) => p.profileApplied);

  return (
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
      <button
        type="button"
        onClick={onStartGame}
        disabled={!isConnectionOpen || !allReady}
        className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/25 px-5 text-base font-semibold text-emerald-50 shadow-lg shadow-emerald-950/40 transition hover:bg-emerald-500/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400/50 disabled:cursor-not-allowed disabled:opacity-40 md:min-h-11 md:text-sm"
      >
        <Play className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
        Begin operation
      </button>
    </motion.section>
  );
}

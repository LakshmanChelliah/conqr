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
      className="parchment-surface-strong overflow-hidden rounded-xl p-5 md:p-6 lg:col-span-2 lg:row-start-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center rounded-md bg-[color:var(--wax-emerald)]/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--wax-emerald)]">
          Ready
        </span>
        <span className="text-sm text-[color:var(--ink-faint)]">Host only</span>
      </div>
      <div className="mt-3">
        <p className="text-lg font-bold tracking-tight text-[color:var(--ink-strong)]">
          Start the match
        </p>
        <p className="mt-1 text-sm leading-relaxed text-[color:var(--ink-faint)]">
          Needs at least two players, and everyone must save their name &amp; color.
        </p>
      </div>
      <div className="mt-4">
        <div className="mb-2 flex items-center justify-between gap-2 text-xs font-medium text-[color:var(--ink-faint)]">
          <span>Readiness</span>
          <span className="font-mono tabular-nums text-[color:var(--ink-strong)]">
            {readyCount}/{total} ready
          </span>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-[color:var(--ops-surface-muted)]"
          role="progressbar"
          aria-valuenow={readyCount}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-label={`${readyCount} of ${total} players ready`}
        >
          <div
            className="h-full rounded-full bg-[color:var(--wax-emerald)] transition-[width] duration-300"
            style={{ width: `${total > 0 ? (readyCount / total) * 100 : 0}%` }}
          />
        </div>
        {!allReady && (
          <p className="mt-3 text-sm text-[color:var(--wax-red)]">
            Waiting for everyone to tap <span className="font-semibold">Ready Up</span>.
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onStartGame}
        disabled={!isConnectionOpen || !allReady}
        className="mt-5 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[color:var(--wax-red)] px-5 text-base font-semibold text-white shadow-sm transition hover:bg-[color:var(--wax-red-bright)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-red)] disabled:cursor-not-allowed disabled:opacity-40 md:min-h-11 md:text-sm"
      >
        <Play className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
        Start game
      </button>
    </motion.section>
  );
}

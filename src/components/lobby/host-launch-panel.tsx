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
      className="parchment-surface-strong overflow-hidden rounded-2xl p-6 md:p-7 lg:col-span-2 lg:row-start-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center rounded-md border border-[color:var(--wax-emerald)]/45 bg-[color:var(--wax-emerald)]/15 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-[color:var(--wax-emerald)]">
          Launch
        </span>
        <span className="text-xs font-medium text-[color:var(--ink-faint)]">Host only</span>
      </div>
      <div className="mt-4 flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--wax-emerald)]/45 bg-[color:var(--wax-emerald)]/15">
          <Play className="h-5 w-5 text-[color:var(--wax-emerald)]" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <p className="display-serif text-lg font-semibold text-[color:var(--ink-strong)] md:text-base">
            Start the match
          </p>
          <p className="mt-1 text-sm leading-relaxed text-[color:var(--ink-faint)]">
            Requires at least two players and everyone saved their callsign &amp; color.
          </p>
        </div>
      </div>
      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between gap-2 text-[11px] font-medium uppercase tracking-wide text-[color:var(--ink-faint)]">
          <span>Readiness</span>
          <span className="font-mono tabular-nums text-[color:var(--ink-strong)]">
            {readyCount}/{total} ready
          </span>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-[color:var(--parchment-deep)]"
          role="progressbar"
          aria-valuenow={readyCount}
          aria-valuemin={0}
          aria-valuemax={total}
          aria-label={`${readyCount} of ${total} players ready`}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[color:var(--wax-emerald)] to-[color:var(--wax-gold)] transition-[width] duration-300"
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
        className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[color:var(--wax-red)] bg-[color:var(--wax-red)] px-5 text-base font-semibold text-[color:var(--parchment-bg)] shadow-[0_4px_18px_-8px_rgba(155,28,28,0.45)] transition hover:bg-[color:var(--wax-red-bright)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] disabled:cursor-not-allowed disabled:opacity-40 md:min-h-11 md:text-sm"
      >
        <Play className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
        Begin operation
      </button>
    </motion.section>
  );
}

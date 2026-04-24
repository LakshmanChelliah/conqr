"use client";

import { useMemo } from "react";
import { BarChart3 } from "lucide-react";
import {
  countOwnedTerritories,
  reinforceGrant,
  sumArmiesForPlayer,
} from "@/lib/reinforce-stats";
import type { RoomSnapshot } from "@/types/game-room";

const ACCENT = [
  "border-red-500/30 bg-red-500/5",
  "border-amber-500/30 bg-amber-500/5",
  "border-emerald-500/30 bg-emerald-500/5",
  "border-violet-500/30 bg-violet-500/5",
  "border-blue-500/30 bg-blue-500/5",
  "border-fuchsia-500/30 bg-fuchsia-500/5",
];

type Props = { snapshot: RoomSnapshot };

type ForceRow = {
  accent: string;
  eliminated: boolean;
  showDash: boolean;
  terr: number;
  troops: number;
  bonus: number;
  name: string;
  playerIndex: number;
  forfeited: boolean;
  disconnected: boolean;
};

export function MatchStatsPanel({ snapshot }: Props) {
  const { players, territoryState, phase } = snapshot;

  const rows: ForceRow[] = useMemo(() => {
    return players.map((p) => {
      const accent = ACCENT[p.colorIndex % ACCENT.length];
      const eliminated = p.status === "eliminated";
      const showDash = eliminated;
      const terr = showDash ? 0 : countOwnedTerritories(territoryState, p.playerIndex);
      const troops = showDash ? 0 : sumArmiesForPlayer(territoryState, p.playerIndex);
      const bonus = showDash ? 0 : reinforceGrant(territoryState, p.playerIndex);
      const name = p.displayName.trim() || `Player ${p.playerIndex + 1}`;
      const disconnected = p.status === "disconnected";
      return {
        accent,
        eliminated,
        showDash,
        terr,
        troops,
        bonus,
        name,
        playerIndex: p.playerIndex,
        forfeited: p.status === "forfeited",
        disconnected,
      };
    });
  }, [players, territoryState]);

  if (phase === "lobby") return null;

  return (
    <section
      aria-labelledby="force-overview-heading"
      className="overflow-hidden rounded-3xl border border-white/[0.08] bg-slate-950/50 p-4 shadow-xl shadow-black/30 ring-1 ring-white/[0.04] backdrop-blur-md sm:p-5 md:p-6"
    >
      <div className="flex gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-600/40 bg-slate-900/80 text-slate-300 md:h-11 md:w-11">
          <BarChart3 className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="force-overview-heading" className="text-base font-semibold tracking-tight text-slate-100 md:text-sm">
            Force overview
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 md:text-xs">
            <span className="md:hidden">Troops, regions held, and reinforce bonus per seat.</span>
            <span className="hidden md:inline">
              Troops on the board, regions held, and reinforcement bonus if that seat were taking a turn.
            </span>
          </p>
        </div>
      </div>

      {/* Portrait / narrow: stacked cards, no horizontal scroll */}
      <ul className="mt-4 flex flex-col gap-2.5 md:hidden" aria-label="Force by player">
        {rows.map((row) => (
          <li
            key={row.playerIndex}
            className={`rounded-xl border px-3 py-3 shadow-sm shadow-black/20 ${row.accent}`}
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="min-w-0 max-w-full truncate font-medium text-slate-100">{row.name}</span>
              {row.eliminated && (
                <span className="shrink-0 rounded border border-rose-500/30 bg-rose-950/40 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-rose-300">
                  Out
                </span>
              )}
              {row.forfeited && (
                <span className="shrink-0 rounded border border-amber-500/30 bg-amber-950/30 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-300">
                  Forfeited
                </span>
              )}
              {row.disconnected && (
                <span className="shrink-0 rounded border border-sky-500/30 bg-sky-950/30 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-sky-300">
                  Reconnecting
                </span>
              )}
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2">
              <div className="rounded-lg bg-black/20 px-2 py-2 text-center ring-1 ring-white/[0.04]">
                <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Troops</dt>
                <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums leading-none text-slate-100">
                  {row.showDash ? "-" : row.troops}
                </dd>
              </div>
              <div className="rounded-lg bg-black/20 px-2 py-2 text-center ring-1 ring-white/[0.04]">
                <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Regions</dt>
                <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums leading-none text-slate-100">
                  {row.showDash ? "-" : row.terr}
                </dd>
              </div>
              <div className="rounded-lg bg-black/20 px-2 py-2 text-center ring-1 ring-white/[0.04]">
                <dt className="text-[10px] font-medium uppercase tracking-wide text-slate-500">Bonus</dt>
                <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums leading-none text-cyan-200/95">
                  {row.showDash ? "-" : row.bonus}
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>

      {/* md+: full table */}
      <div className="mt-5 hidden overflow-x-auto rounded-xl border border-white/5 md:block">
        <table className="w-full min-w-0 border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 bg-slate-950/80 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="px-3 py-2.5 text-left font-medium">Player</th>
              <th className="px-3 py-2.5 text-right font-medium">Troops</th>
              <th className="px-3 py-2.5 text-right font-medium">Territories</th>
              <th className="px-3 py-2.5 text-right font-medium">Bonus</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.playerIndex}
                className={`border-b border-white/[0.04] transition-colors last:border-0 hover:bg-white/[0.02] ${row.accent}`}
              >
                <td className="px-3 py-2.5 pr-3 font-medium text-slate-100">
                  <span className="inline-flex max-w-[12rem] truncate rounded-md border border-white/10 bg-black/25 px-2 py-0.5 text-sm md:max-w-none">
                    {row.name}
                  </span>
                  {row.eliminated && (
                    <span className="ml-2 text-[10px] font-semibold uppercase text-rose-400">Out</span>
                  )}
                  {row.forfeited && (
                    <span className="ml-2 text-[10px] font-semibold uppercase text-amber-400">Forfeited</span>
                  )}
                  {row.disconnected && (
                    <span className="ml-2 text-[10px] font-semibold uppercase text-sky-400">Reconnecting</span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                  {row.showDash ? "-" : row.troops}
                </td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-200">
                  {row.showDash ? "-" : row.terr}
                </td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-cyan-200/90">
                  {row.showDash ? "-" : row.bonus}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

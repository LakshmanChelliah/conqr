"use client";

import { BarChart3 } from "lucide-react";
import {
  countOwnedTerritories,
  reinforceGrant,
  sumArmiesForPlayer,
} from "@/lib/reinforce-stats";
import type { RoomSnapshot } from "@/types/game-room";

const ACCENT = [
  "border-cyan-500/30 bg-cyan-500/5",
  "border-violet-500/30 bg-violet-500/5",
  "border-emerald-500/30 bg-emerald-500/5",
  "border-rose-500/30 bg-rose-500/5",
  "border-amber-500/30 bg-amber-500/5",
  "border-sky-500/30 bg-sky-500/5",
];

type Props = { snapshot: RoomSnapshot };

export function MatchStatsPanel({ snapshot }: Props) {
  const { players, territoryState, phase } = snapshot;
  if (phase === "lobby") return null;

  return (
    <section
      aria-labelledby="force-overview-heading"
      className="overflow-hidden rounded-3xl border border-white/[0.08] bg-slate-950/50 p-5 shadow-xl shadow-black/30 ring-1 ring-white/[0.04] backdrop-blur-md md:p-6"
    >
      <div className="flex gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-600/40 bg-slate-900/80 text-slate-300">
          <BarChart3 className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="force-overview-heading" className="text-base font-semibold tracking-tight text-slate-100 md:text-sm">
            Force overview
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-500 md:text-xs">
            Troops on the board, regions held, and reinforcement bonus if that seat were taking a turn.
          </p>
        </div>
      </div>
      <div className="mt-5 overflow-x-auto rounded-xl border border-white/5">
        <table className="w-full min-w-[520px] border-collapse text-left text-base md:text-sm">
          <thead>
            <tr className="border-b border-white/10 bg-slate-950/80 text-[10px] font-semibold uppercase tracking-wider text-slate-500 md:text-[10px]">
              <th className="px-3 py-3 text-left font-medium md:py-2.5">Player</th>
              <th className="px-3 py-3 text-right font-medium md:py-2.5">Troops</th>
              <th className="px-3 py-3 text-right font-medium md:py-2.5">Territories</th>
              <th className="px-3 py-3 text-right font-medium md:py-2.5">Bonus</th>
            </tr>
          </thead>
          <tbody>
            {players.map((p) => {
              const accent = ACCENT[p.colorIndex % ACCENT.length];
              const eliminated = p.status === "eliminated";
              const showDash = eliminated;
              const terr = showDash ? 0 : countOwnedTerritories(territoryState, p.playerIndex);
              const troops = showDash ? 0 : sumArmiesForPlayer(territoryState, p.playerIndex);
              const bonus = showDash ? 0 : reinforceGrant(territoryState, p.playerIndex);
              const name = p.displayName.trim() || `Player ${p.playerIndex + 1}`;
              return (
                <tr
                  key={p.playerIndex}
                  className={`border-b border-white/[0.04] transition-colors last:border-0 hover:bg-white/[0.02] ${accent}`}
                >
                  <td className="px-3 py-3 pr-3 font-medium text-slate-100 md:py-2.5">
                    <span className="inline-flex max-w-[12rem] truncate rounded-md border border-white/10 bg-black/25 px-2 py-1 text-sm md:max-w-none md:py-0.5">
                      {name}
                    </span>
                    {eliminated && (
                      <span className="ml-2 text-xs font-semibold uppercase text-rose-400 md:text-[10px]">Out</span>
                    )}
                    {p.status === "forfeited" && (
                      <span className="ml-2 text-xs font-semibold uppercase text-amber-400 md:text-[10px]">Forfeited</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-200 md:py-2.5">
                    {showDash ? "—" : troops}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-200 md:py-2.5">
                    {showDash ? "—" : terr}
                  </td>
                  <td className="px-3 py-3 text-right font-mono tabular-nums text-cyan-200/90 md:py-2.5">
                    {showDash ? "—" : bonus}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

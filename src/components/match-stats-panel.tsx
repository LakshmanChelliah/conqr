"use client";

import { useMemo } from "react";
import { BarChart3 } from "lucide-react";
import {
  countOwnedTerritories,
  reinforceGrant,
  sumArmiesForPlayer,
} from "@/lib/reinforce-stats";
import type { RoomSnapshot } from "@/types/game-room";
import { PLAYER_ACCENT } from "@/components/lobby/lobby-styles";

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
      const accent = PLAYER_ACCENT[p.colorIndex % PLAYER_ACCENT.length];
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
      className="parchment-surface overflow-hidden rounded-3xl p-4 sm:p-5 md:p-6"
    >
      <div className="flex gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)] text-[color:var(--ink-faint)] md:h-11 md:w-11">
          <BarChart3 className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <h2
            id="force-overview-heading"
            className="display-serif text-base font-semibold tracking-tight text-[color:var(--ink-strong)] md:text-sm"
          >
            Force overview
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[color:var(--ink-faint)] md:text-xs">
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
            className={`rounded-xl border px-3 py-3 shadow-sm shadow-[color:var(--paper-shadow)] ${row.accent}`}
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="min-w-0 max-w-full truncate font-medium text-[color:var(--ink-strong)]">{row.name}</span>
              {row.eliminated && (
                <span className="shrink-0 rounded border border-[color:var(--wax-red)]/40 bg-[color:var(--wax-red)]/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[color:var(--wax-red)]">
                  Out
                </span>
              )}
              {row.forfeited && (
                <span className="shrink-0 rounded border border-[color:var(--wax-gold)]/40 bg-[color:var(--wax-gold)]/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[color:var(--wax-gold)]">
                  Forfeited
                </span>
              )}
              {row.disconnected && (
                <span className="shrink-0 rounded border border-[#1f3a8a]/40 bg-[#1f3a8a]/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#1f3a8a]">
                  Reconnecting
                </span>
              )}
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2">
              <div className="parchment-inset-card rounded-lg px-2 py-2 text-center">
                <dt className="text-[10px] font-medium uppercase tracking-wide text-[color:var(--ink-mist)]">Troops</dt>
                <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums leading-none text-[color:var(--ink-strong)]">
                  {row.showDash ? "-" : row.troops}
                </dd>
              </div>
              <div className="parchment-inset-card rounded-lg px-2 py-2 text-center">
                <dt className="text-[10px] font-medium uppercase tracking-wide text-[color:var(--ink-mist)]">Regions</dt>
                <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums leading-none text-[color:var(--ink-strong)]">
                  {row.showDash ? "-" : row.terr}
                </dd>
              </div>
              <div className="parchment-inset-card rounded-lg px-2 py-2 text-center">
                <dt className="text-[10px] font-medium uppercase tracking-wide text-[color:var(--ink-mist)]">Bonus</dt>
                <dd className="mt-0.5 font-mono text-base font-semibold tabular-nums leading-none text-[color:var(--wax-gold)]">
                  {row.showDash ? "-" : row.bonus}
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>

      {/* md+: full table */}
      <div className="mt-5 hidden overflow-x-auto rounded-xl border border-[color:var(--paper-stroke)] md:block">
        <table className="w-full min-w-0 border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[color:var(--paper-stroke)] bg-[color:var(--parchment-deep)] text-[10px] font-semibold uppercase tracking-wider text-[color:var(--ink-faint)]">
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
                className={`border-b border-[color:var(--paper-stroke)]/60 transition-colors last:border-0 hover:bg-[color:var(--parchment-inset)]/50 ${row.accent}`}
              >
                <td className="px-3 py-2.5 pr-3 font-medium text-[color:var(--ink-strong)]">
                  <span className="inline-flex max-w-[12rem] truncate rounded-md border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-bg)]/60 px-2 py-0.5 text-sm md:max-w-none">
                    {row.name}
                  </span>
                  {row.eliminated && (
                    <span className="ml-2 text-[10px] font-semibold uppercase text-[color:var(--wax-red)]">Out</span>
                  )}
                  {row.forfeited && (
                    <span className="ml-2 text-[10px] font-semibold uppercase text-[color:var(--wax-gold)]">Forfeited</span>
                  )}
                  {row.disconnected && (
                    <span className="ml-2 text-[10px] font-semibold uppercase text-[#1f3a8a]">Reconnecting</span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[color:var(--ink-strong)]">
                  {row.showDash ? "-" : row.troops}
                </td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[color:var(--ink-strong)]">
                  {row.showDash ? "-" : row.terr}
                </td>
                <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[color:var(--wax-gold)]">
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

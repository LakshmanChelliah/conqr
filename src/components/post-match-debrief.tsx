"use client";

import { useMemo } from "react";
import { Crosshair, Flame, Scroll, ScrollText, Swords, Target } from "lucide-react";
import { PLAYER_ACCENT } from "@/components/lobby/lobby-styles";
import { TERRITORY_BY_ID } from "@/data/risk-board";
import { describeMission } from "@/lib/mission-client";
import type { MatchStats, RoomSnapshot } from "@/types/game-room";

type Props = { snapshot: RoomSnapshot };

/**
 * "Dice luck" coarse signal per seat: net armies inflicted on defenders minus
 * armies the seat lost on offense, divided by battles fought. Positive = the
 * seat won more dice than they lost on average. Returns `null` when the seat
 * fought nothing so we can render a dash instead of a misleading "0.0".
 */
function diceLuckPerBattle(stats: MatchStats, playerIndex: number): number | null {
  const battles = stats.battlesByPlayer[playerIndex] ?? 0;
  if (battles === 0) return null;
  const inflicted = stats.defenderLossesByPlayer[playerIndex] ?? 0;
  const suffered = stats.attackerLossesByPlayer[playerIndex] ?? 0;
  return (inflicted - suffered) / battles;
}

function formatLuck(luck: number | null): string {
  if (luck === null) return "–";
  const rounded = Math.round(luck * 10) / 10;
  if (rounded > 0) return `+${rounded.toFixed(1)}`;
  return rounded.toFixed(1);
}

function territoryName(id: string): string {
  return TERRITORY_BY_ID[id]?.name ?? id;
}

export function PostMatchDebrief({ snapshot }: Props) {
  const { matchStats, missionsReveal, players, gameRules } = snapshot;

  const playerLabel = useMemo(
    () =>
      (i: number): string =>
        players[i]?.displayName?.trim() || `Player ${i + 1}`,
    [players]
  );

  const seatRows = useMemo(() => {
    if (!matchStats) return [];
    return players.map((p) => ({
      playerIndex: p.playerIndex,
      colorIndex: p.colorIndex,
      name: playerLabel(p.playerIndex),
      captures: matchStats.capturesByPlayer[p.playerIndex] ?? 0,
      battles: matchStats.battlesByPlayer[p.playerIndex] ?? 0,
      cards: matchStats.cardsTradedByPlayer[p.playerIndex] ?? 0,
      luck: diceLuckPerBattle(matchStats, p.playerIndex),
    }));
  }, [matchStats, players, playerLabel]);

  const showMissionsReveal = Boolean(
    missionsReveal && missionsReveal.length > 0 && gameRules?.winCondition === "missions"
  );

  if (!matchStats && !showMissionsReveal) return null;

  return (
    <section
      aria-labelledby="post-match-debrief-heading"
      className="mt-5 flex flex-col gap-4 rounded-2xl border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/60 p-4"
    >
      <div className="flex items-center gap-2">
        <ScrollText className="h-4 w-4 text-[color:var(--wax-gold)]" aria-hidden />
        <h3
          id="post-match-debrief-heading"
          className="display-serif text-sm font-semibold tracking-tight text-[color:var(--ink-strong)]"
        >
          Debrief
        </h3>
      </div>

      {matchStats?.biggestBattle && matchStats.biggestBattle.combinedLosses > 0 && (
        <BiggestBattleCallout
          stats={matchStats}
          playerLabel={playerLabel}
        />
      )}

      {matchStats && seatRows.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-[color:var(--paper-stroke)]/60">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-[color:var(--parchment-deep)] text-[10px] uppercase tracking-wider text-[color:var(--ink-faint)]">
                <th className="px-3 py-2 font-medium">Seat</th>
                <th className="px-2 py-2 text-right font-medium" title="Territories captured this match">
                  <span className="inline-flex items-center gap-1">
                    <Crosshair className="h-3 w-3" aria-hidden />
                    <span>Captures</span>
                  </span>
                </th>
                <th className="px-2 py-2 text-right font-medium" title="Combat rounds fought, attacker or defender">
                  <span className="inline-flex items-center gap-1">
                    <Swords className="h-3 w-3" aria-hidden />
                    <span>Battles</span>
                  </span>
                </th>
                <th className="px-2 py-2 text-right font-medium" title="Card sets traded">
                  <span className="inline-flex items-center gap-1">
                    <Scroll className="h-3 w-3" aria-hidden />
                    <span>Sets</span>
                  </span>
                </th>
                <th
                  className="px-2 py-2 text-right font-medium"
                  title="Dice luck per battle: armies inflicted minus armies lost, divided by battles fought"
                >
                  <span className="inline-flex items-center gap-1">
                    <Target className="h-3 w-3" aria-hidden />
                    <span>Luck</span>
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {seatRows.map((row) => (
                <tr
                  key={row.playerIndex}
                  className={`border-t border-[color:var(--paper-stroke)]/40 ${
                    PLAYER_ACCENT[row.colorIndex % PLAYER_ACCENT.length]
                  }`}
                >
                  <td className="px-3 py-2 font-medium text-[color:var(--ink-strong)]">
                    <span className="block max-w-[10rem] truncate">{row.name}</span>
                  </td>
                  <td className="px-2 py-2 text-right font-mono tabular-nums text-[color:var(--ink-strong)]">
                    {row.captures}
                  </td>
                  <td className="px-2 py-2 text-right font-mono tabular-nums text-[color:var(--ink-strong)]">
                    {row.battles}
                  </td>
                  <td className="px-2 py-2 text-right font-mono tabular-nums text-[color:var(--ink-strong)]">
                    {row.cards}
                  </td>
                  <td
                    className={`px-2 py-2 text-right font-mono tabular-nums ${
                      row.luck === null
                        ? "text-[color:var(--ink-mist)]"
                        : row.luck >= 0
                          ? "text-[color:var(--wax-emerald)]"
                          : "text-[color:var(--wax-red)]"
                    }`}
                  >
                    {formatLuck(row.luck)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {showMissionsReveal && missionsReveal && (
        <div className="rounded-xl border border-[color:var(--paper-stroke)]/60 bg-[color:var(--parchment-bg)]/60 p-3">
          <p className="text-[10px] uppercase tracking-wider text-[color:var(--ink-faint)]">
            Orders revealed
          </p>
          <ul className="mt-2 flex flex-col gap-1.5">
            {missionsReveal.map((entry) => (
              <li key={entry.playerIndex} className="flex items-start gap-2 text-xs">
                <span
                  aria-hidden
                  className={`mt-1 inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-[color:var(--ink-faint)]/40 ${
                    PLAYER_ACCENT[(players[entry.playerIndex]?.colorIndex ?? 0) % PLAYER_ACCENT.length]
                  }`}
                />
                <span className="min-w-0 flex-1">
                  <span className="font-medium text-[color:var(--ink-strong)]">
                    {playerLabel(entry.playerIndex)}:
                  </span>{" "}
                  <span className="text-[color:var(--ink-faint)]">
                    {describeMission(entry.mission, playerLabel)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function BiggestBattleCallout({
  stats,
  playerLabel,
}: {
  stats: MatchStats;
  playerLabel: (i: number) => string;
}) {
  const bb = stats.biggestBattle;
  if (!bb) return null;
  const attacker = playerLabel(bb.attackerIndex);
  const defender = bb.defenderIndex >= 0 ? playerLabel(bb.defenderIndex) : null;
  return (
    <div className="flex items-start gap-3 rounded-xl border border-[color:var(--wax-red)]/35 bg-[color:var(--wax-red)]/10 p-3">
      <Flame className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--wax-red)]" aria-hidden />
      <div className="min-w-0 text-xs leading-relaxed text-[color:var(--ink-strong)]">
        <p className="text-[10px] uppercase tracking-wider text-[color:var(--ink-faint)]">
          Biggest battle
        </p>
        <p className="mt-1">
          <span className="font-medium">{attacker}</span> stormed{" "}
          <span className="font-medium">{territoryName(bb.toTerritoryId)}</span>
          {defender && (
            <>
              {" "}from <span className="font-medium">{territoryName(bb.fromTerritoryId)}</span>, hitting{" "}
              <span className="font-medium">{defender}</span>
            </>
          )}
          {!defender && (
            <>
              {" "}from <span className="font-medium">{territoryName(bb.fromTerritoryId)}</span>
            </>
          )}
          .{" "}
          <span className="font-mono tabular-nums text-[color:var(--wax-red)]">
            {bb.combinedLosses}
          </span>{" "}
          armies fell.
        </p>
      </div>
    </div>
  );
}

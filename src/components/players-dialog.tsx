"use client";

import { useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { Meeple } from "@/components/meeple";
import { TableDialog } from "@/components/table-dialog";
import { isOut, playerName, statusNote } from "@/components/player-strip";
import { CONTINENT_DISPLAY_NAME } from "@/data/risk-board";
import { seatColor } from "@/lib/player-colors";
import {
  countOwnedTerritories,
  ownedContinentBonuses,
  reinforceGrant,
  sumArmiesForPlayer,
} from "@/lib/reinforce-stats";
import type { RoomSnapshot } from "@/types/game-room";

type Props = {
  open: boolean;
  onClose: () => void;
  snapshot: RoomSnapshot;
  myPlayerIndex: number | null;
  mutedSeats: ReadonlySet<number>;
  onToggleMute: (playerIndex: number) => void;
  canForfeit: boolean;
  onForfeit: () => void;
};

/** Who holds what, plus the rarely used controls: muting emotes and giving up. */
export function PlayersDialog({
  open,
  onClose,
  snapshot,
  myPlayerIndex,
  mutedSeats,
  onToggleMute,
  canForfeit,
  onForfeit,
}: Props) {
  const [confirming, setConfirming] = useState(false);
  const { players, territoryState: ts, cardCounts, gameRules } = snapshot;
  return (
    <>
      <TableDialog open={open && !confirming} onClose={onClose} title="Around the table" width="max-w-xl">
        <ul className="flex flex-col gap-3">
          {players.map((p, i) => {
            const note = statusNote(p);
            const out = isOut(p);
            const continents = ownedContinentBonuses(ts, i).map((c) => CONTINENT_DISPLAY_NAME[c.continentId]);
            const stats: [string, number][] = [
              ["Armies", sumArmiesForPlayer(ts, i)],
              ["Regions", countOwnedTerritories(ts, i)],
              ["Next turn", reinforceGrant(ts, i)],
            ];
            if (gameRules?.cardsEnabled) stats.push(["Cards", cardCounts?.[i] ?? 0]);
            return (
              <li key={i} className="parchment-inset-card rounded-2xl p-3">
                <div className="flex items-center gap-3">
                  <Meeple color={seatColor(p.colorIndex)} fallen={out} className="h-11 w-11" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-lg font-extrabold leading-tight text-ink-strong">
                      {playerName(players, i)}
                      {i === myPlayerIndex ? " (you)" : ""}
                    </p>
                    <p className="text-sm leading-snug text-ink-faint">
                      {note ?? (continents.length > 0 ? `Holds ${continents.join(" and ")}` : p.isBot ? "Bot" : "Playing")}
                    </p>
                  </div>
                  {i !== myPlayerIndex && !p.isBot && (
                    <button
                      type="button"
                      onClick={() => onToggleMute(i)}
                      aria-pressed={mutedSeats.has(i)}
                      aria-label={`Mute emotes from ${playerName(players, i)}`}
                      className="btn btn-icon"
                    >
                      {mutedSeats.has(i) ? <VolumeX className="h-5 w-5" aria-hidden /> : <Volume2 className="h-5 w-5" aria-hidden />}
                    </button>
                  )}
                </div>
                {!out && (
                  <dl className="mt-2 flex gap-2 text-center">
                    {stats.map(([label, value]) => (
                      <div key={label} className="flex-1 rounded-xl bg-card py-1.5">
                        <dd className="font-display text-xl tabular-nums leading-tight text-ink-strong">
                          {label === "Next turn" ? `+${value}` : value}
                        </dd>
                        <dt className="text-xs font-bold text-ink-faint">{label}</dt>
                      </div>
                    ))}
                  </dl>
                )}
              </li>
            );
          })}
        </ul>
        {canForfeit && (
          <button type="button" onClick={() => setConfirming(true)} className="btn btn-quiet mt-6 w-full">
            Give up this match
          </button>
        )}
      </TableDialog>
      <TableDialog open={confirming} onClose={() => setConfirming(false)} title="Give up this match?">
        <p className="leading-snug text-ink-faint">
          You stop playing for good. Your armies stay on the board until someone takes them.
        </p>
        <div className="mt-6 flex flex-col gap-4 sm:flex-row-reverse">
          <button
            type="button"
            className="btn btn-primary flex-1"
            onClick={() => {
              onForfeit();
              setConfirming(false);
              onClose();
            }}
          >
            Give up
          </button>
          <button type="button" className="btn btn-quiet flex-1" onClick={() => setConfirming(false)}>
            Keep playing
          </button>
        </div>
      </TableDialog>
    </>
  );
}

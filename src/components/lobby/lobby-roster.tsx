"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Pencil, X } from "lucide-react";
import { Meeple } from "@/components/meeple";
import { BOT_LEVELS } from "@/components/lobby/bot-panel";
import { seatColor } from "@/lib/player-colors";
import type { PlayerPublic, RoomSnapshot } from "@/types/game-room";

export const MAX_SEATS = 6;

type Props = {
  snapshot: RoomSnapshot;
  myConnectionId: string | null;
  onEditSeat: () => void;
  /** True when the local seat is the host. Enables the per-bot remove button. */
  isHost: boolean;
  onRemoveBot: (playerIndex: number) => void;
};

/** Six chairs around the table, taken and empty. */
export function LobbyRoster({ snapshot, myConnectionId, onEditSeat, isHost, onRemoveBot }: Props) {
  const reduced = useReducedMotion() === true;
  const { players } = snapshot;

  const seatNote = (p: PlayerPublic): string => {
    if (p.isBot) return `${BOT_LEVELS.find((l) => l.id === (p.botDifficulty ?? "recruit"))?.label} bot`;
    if (!p.profileApplied) return "Picking a name";
    return snapshot.hostConnectionId === p.connectionId ? "Host, ready" : "Ready";
  };

  return (
    <ul className="grid gap-x-3 gap-y-4 sm:grid-cols-2" aria-label="Seats">
      <AnimatePresence initial={false} mode="popLayout">
        {players.map((p) => {
          const isYou = myConnectionId !== null && p.connectionId === myConnectionId;
          const name = (p.profileApplied && p.displayName) || (isYou ? "You" : "New player");
          return (
            <motion.li
              key={p.connectionId || `seat-${p.playerIndex}`}
              layout={!reduced}
              initial={reduced ? false : { y: -26, opacity: 0, rotate: -2 }}
              animate={{ y: 0, opacity: 1, rotate: 0 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ type: "spring", stiffness: 420, damping: 24 }}
              className="parchment-surface flex min-h-20 items-center gap-3 rounded-2xl py-2.5 pl-3 pr-3"
            >
              <Meeple color={seatColor(p.colorIndex)} className={`h-14 w-14 ${p.profileApplied ? "" : "opacity-60"}`} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-lg font-extrabold leading-tight text-ink-strong">
                  {name}
                  {isYou && name !== "You" ? " (you)" : ""}
                </p>
                <p className="truncate text-ink-faint">{seatNote(p)}</p>
              </div>
              {isYou && (
                <button type="button" onClick={onEditSeat} className="btn btn-quiet btn-sm shrink-0">
                  <Pencil className="h-4 w-4" aria-hidden />
                  {p.profileApplied ? "Edit" : "Set up"}
                </button>
              )}
              {isHost && p.isBot && (
                <button
                  type="button"
                  onClick={() => onRemoveBot(p.playerIndex)}
                  aria-label={`Remove ${name}`}
                  className="btn btn-quiet btn-icon shrink-0"
                >
                  <X className="h-5 w-5" aria-hidden />
                </button>
              )}
            </motion.li>
          );
        })}
      </AnimatePresence>
      {Array.from({ length: Math.max(0, MAX_SEATS - players.length) }, (_, i) => (
        <li
          key={`empty-${i}`}
          className={`min-h-20 items-center rounded-2xl border-[3px] border-dashed border-felt-ink-soft/45 px-5 font-bold text-felt-ink-soft ${
            i > 0 ? "hidden sm:flex" : "flex"
          }`}
        >
          Empty seat
        </li>
      ))}
    </ul>
  );
}

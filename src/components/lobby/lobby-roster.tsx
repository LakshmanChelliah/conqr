"use client";

import { motion } from "framer-motion";
import { Bot, Edit3, Loader2, Shield, Users, X } from "lucide-react";
import { PLAYER_TERRITORY_FILLS } from "@/lib/player-colors";
import { initials } from "@/lib/room-header-copy";
import type { RoomSnapshot } from "@/types/game-room";
import { LOBBY_WIDGET, PLAYER_ACCENT } from "./lobby-styles";

type Props = {
  snapshot: RoomSnapshot;
  myConnectionId: string | null;
  status: "connecting" | "open" | "closed" | "error";
  onEditSeat: () => void;
  /** True when the local seat is the host. Enables the per-bot remove button. */
  isHost?: boolean;
  /** Host action: removes the bot at `playerIndex`. No-op for non-hosts. */
  onRemoveBot?: (playerIndex: number) => void;
};

export function LobbyRoster({ snapshot, myConnectionId, status, onEditSeat, isHost = false, onRemoveBot }: Props) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.1 }}
      aria-labelledby="lobby-roster-heading"
      className={`${LOBBY_WIDGET} flex flex-col lg:col-start-1 lg:row-start-2 lg:min-h-0`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-md border border-[color:var(--paper-stroke)] bg-[color:var(--wax-emerald)]/15 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-[color:var(--wax-emerald)]">
            Squad
          </span>
          <span className="text-xs font-medium text-[color:var(--ink-faint)]">Who&apos;s here</span>
        </div>
        {status === "connecting" && (
          <span className="inline-flex items-center gap-2 rounded-full border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/80 px-2.5 py-1 text-[11px] text-[color:var(--ink-faint)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            Syncing…
          </span>
        )}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/80 text-[color:var(--wax-emerald)]">
          <Shield className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <h2
            id="lobby-roster-heading"
            className="display-serif text-lg font-semibold tracking-tight text-[color:var(--ink-strong)]"
          >
            Squad roster
          </h2>
          <p className="mt-0.5 text-sm text-[color:var(--ink-faint)]">Live list: updates when players join or save their profile.</p>
        </div>
      </div>
      <ul
        className="mt-5 flex flex-col gap-2.5 lg:min-h-0 lg:flex-1 lg:max-h-[min(55vh,32rem)] lg:overflow-y-auto lg:pr-1"
        aria-label="Players in lobby"
      >
        {snapshot.players.length === 0 ? (
          <li className="rounded-xl border border-dashed border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/35 px-4 py-10 text-center">
            <Users className="mx-auto h-8 w-8 text-[color:var(--ink-mist)]" aria-hidden />
            <p className="mt-3 text-sm font-medium text-[color:var(--ink-strong)]">No one here yet</p>
            <p className="mt-1 text-xs text-[color:var(--ink-faint)]">Share the invite link: players appear as they connect.</p>
          </li>
        ) : (
          snapshot.players.map((p) => {
            const isYou = myConnectionId !== null && p.connectionId === myConnectionId;
            const isHostPlayer = snapshot.hostConnectionId === p.connectionId;
            const isBotRow = Boolean(p.isBot);
            const label = p.displayName.length > 0 ? p.displayName : isYou ? "Set your callsign" : "Recruit";
            const accent = PLAYER_ACCENT[p.colorIndex % PLAYER_ACCENT.length];
            const badge = p.displayName.length > 0 ? p.displayName : isYou ? "?" : "R";
            const ready = p.profileApplied === true;
            const swatch = PLAYER_TERRITORY_FILLS[p.colorIndex % 6];
            return (
              <li
                key={p.connectionId || `seat-${p.playerIndex}`}
                className={`flex min-h-[56px] items-center gap-3 rounded-xl border px-3 py-2.5 transition hover:border-[color:var(--ink-faint)] sm:gap-4 sm:px-4 ${accent}`}
              >
                <div
                  className="display-serif flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 font-mono text-sm font-bold text-[color:var(--parchment-bg)] shadow-inner"
                  style={{
                    backgroundColor: swatch.replace(/0\.\d+/, "0.92"),
                    borderColor: "rgba(40, 22, 10, 0.55)",
                    boxShadow: "inset 0 1px 0 rgba(255, 246, 220, 0.25), 0 1px 4px rgba(40, 22, 10, 0.35)",
                  }}
                >
                  {initials(badge === "?" ? "?" : badge)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-[color:var(--ink-strong)]">{label}</p>
                  <p className="mt-0.5 font-mono text-[10px] tracking-wide text-[color:var(--ink-faint)]">
                    {isBotRow
                      ? `Bot · ${p.botDifficulty ?? "recruit"}`
                      : isYou
                        ? "You · this browser"
                        : "Connected"}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 sm:flex-col sm:items-end">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                      ready
                        ? "border-[color:var(--wax-emerald)]/45 bg-[color:var(--wax-emerald)]/15 text-[color:var(--wax-emerald)]"
                        : "border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/70 text-[color:var(--ink-faint)]"
                    }`}
                  >
                    {ready ? "Ready" : "Pending"}
                  </span>
                  <div className="flex flex-wrap justify-end gap-1">
                    {isHostPlayer && (
                      <span className="rounded-md border border-[color:var(--wax-gold)]/45 bg-[color:var(--wax-gold)]/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--wax-gold)]">
                        Host
                      </span>
                    )}
                    {isYou && (
                      <span className="rounded-md border border-[color:var(--wax-red)]/45 bg-[color:var(--wax-red)]/12 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--wax-red)]">
                        You
                      </span>
                    )}
                    {isBotRow && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[color:var(--ink-faint)]/45 bg-[color:var(--parchment-inset)]/80 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--ink-faint)]">
                        <Bot className="h-3 w-3" aria-hidden />
                        Bot
                      </span>
                    )}
                  </div>
                  {isYou && (
                    <button
                      type="button"
                      onClick={onEditSeat}
                      className="inline-flex items-center gap-1 rounded-md border border-[color:var(--wax-red)]/40 bg-[color:var(--wax-red)]/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--wax-red)] transition hover:bg-[color:var(--wax-red)]/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)]"
                    >
                      <Edit3 className="h-3 w-3" aria-hidden />
                      {ready ? "Edit" : "Set up"}
                    </button>
                  )}
                  {isHost && isBotRow && onRemoveBot && (
                    <button
                      type="button"
                      onClick={() => onRemoveBot(p.playerIndex)}
                      aria-label={`Remove bot ${label}`}
                      className="inline-flex items-center gap-1 rounded-md border border-[color:var(--wax-red)]/40 bg-[color:var(--wax-red)]/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--wax-red)] transition hover:bg-[color:var(--wax-red)]/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)]"
                    >
                      <X className="h-3 w-3" aria-hidden />
                      Remove
                    </button>
                  )}
                </div>
              </li>
            );
          })
        )}
      </ul>
    </motion.section>
  );
}

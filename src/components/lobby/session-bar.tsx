"use client";

import { motion } from "framer-motion";
import { Check, Copy, Eye, Hash, Radio, Users } from "lucide-react";
import { shortRoomCode } from "@/lib/room-header-copy";
import { LOBBY_WIDGET_SESSION } from "./lobby-styles";

type Props = {
  roomId: string;
  status: "connecting" | "open" | "closed" | "error";
  error: string | null;
  playerCount: number;
  copyDone: boolean;
  onCopyInvite: () => void;
  /** Optional read-only share: same URL plus `?spectator=1`. */
  onCopySpectator?: () => void;
  /** True when the current viewer joined as a spectator. */
  isSpectator?: boolean;
};

export function SessionBar({
  roomId,
  status,
  error,
  playerCount,
  copyDone,
  onCopyInvite,
  onCopySpectator,
  isSpectator,
}: Props) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      aria-labelledby="lobby-session-heading"
      className={`${LOBBY_WIDGET_SESSION} lg:col-span-2`}
    >
      <div className="relative flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-md bg-[color:var(--wax-red)]/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[color:var(--wax-red)]">
            Lobby
          </span>
          <span className="text-sm text-[color:var(--ink-faint)]">Invite your squad</span>
        </div>

        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[color:var(--ink-faint)]">
              <Hash className="h-4 w-4 shrink-0" aria-hidden />
              <p id="lobby-session-heading" className="text-xs font-medium uppercase tracking-wide">
                Room code
              </p>
            </div>
            <p className="mt-1.5 break-all font-mono text-2xl font-bold tracking-wide text-[color:var(--ink-strong)] md:text-3xl">
              {shortRoomCode(roomId)}
            </p>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-[color:var(--ink-faint)]">
              Share the invite link so friends join this room. Everyone sees the same roster live.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-[200px] sm:items-end">
            <button
              type="button"
              onClick={onCopyInvite}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[color:var(--wax-red)] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[color:var(--wax-red-bright)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-red)] sm:w-auto md:min-h-11"
            >
              {copyDone ? (
                <Check className="h-4 w-4" aria-hidden />
              ) : (
                <Copy className="h-4 w-4" aria-hidden />
              )}
              {copyDone ? "Copied" : "Copy invite link"}
            </button>
            {onCopySpectator && (
              <button
                type="button"
                onClick={onCopySpectator}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--ops-surface)] px-4 text-xs font-medium text-[color:var(--ink-strong)] transition hover:bg-[color:var(--ops-surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-red)] sm:w-auto"
                title="Spectators join read-only. Useful while a match is in progress."
              >
                <Eye className="h-3.5 w-3.5 text-[color:var(--ink-faint)]" aria-hidden />
                Copy spectator link
              </button>
            )}
            {isSpectator && (
              <p className="text-center text-[11px] font-medium text-[color:var(--wax-red)] sm:text-right">
                You&apos;re here as a spectator.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[color:var(--paper-stroke)] pt-4">
          <span className="inline-flex items-center gap-2 rounded-lg border border-[color:var(--paper-stroke)] bg-[color:var(--ops-surface-muted)] px-3 py-1.5 text-xs font-medium text-[color:var(--ink-strong)]">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                status === "open"
                  ? "bg-[color:var(--wax-emerald)]"
                  : status === "connecting"
                    ? "animate-pulse bg-[color:var(--wax-gold)]"
                    : "bg-[color:var(--wax-red)]"
              }`}
              aria-hidden
            />
            <Radio className="h-3.5 w-3.5 opacity-70" aria-hidden />
            {status === "open" ? "Connected" : status === "connecting" ? "Connecting…" : status}
          </span>
          <span className="inline-flex items-center gap-2 rounded-lg border border-[color:var(--paper-stroke)] bg-[color:var(--ops-surface-muted)] px-3 py-1.5 text-xs font-medium text-[color:var(--ink-strong)]">
            <Users className="h-3.5 w-3.5 text-[color:var(--ink-faint)]" aria-hidden />
            {playerCount} {playerCount === 1 ? "player" : "players"}
          </span>
          {error && (
            <span className="text-xs font-medium text-[color:var(--wax-red)]" role="alert">
              {error}
            </span>
          )}
        </div>
      </div>
    </motion.section>
  );
}

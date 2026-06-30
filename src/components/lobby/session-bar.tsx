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
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      aria-labelledby="lobby-session-heading"
      className={`${LOBBY_WIDGET_SESSION} lg:col-span-2`}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.18]"
        style={{
          backgroundImage: `radial-gradient(circle at 25% 20%, rgba(110, 60, 22, 0.18) 0px, transparent 30%), radial-gradient(circle at 80% 80%, rgba(160, 110, 36, 0.18) 0px, transparent 32%)`,
          backgroundSize: "100% 100%",
        }}
        aria-hidden
      />
      <div className="relative flex flex-col gap-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-md border border-[color:var(--paper-stroke)] bg-[color:var(--wax-red)]/15 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-[color:var(--wax-red)]">
            Session
          </span>
          <span className="text-xs font-medium text-[color:var(--ink-faint)]">Invite your squad</span>
        </div>

        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[color:var(--ink-faint)]">
              <Hash className="h-4 w-4 shrink-0 text-[color:var(--wax-gold)]" aria-hidden />
              <p id="lobby-session-heading" className="font-mono text-[10px] uppercase tracking-[0.28em]">
                Room code
              </p>
            </div>
            <p className="display-serif mt-2 break-all font-mono text-2xl font-semibold tracking-[0.12em] text-[color:var(--ink-strong)] md:text-3xl md:tracking-[0.14em]">
              {shortRoomCode(roomId)}
            </p>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-[color:var(--ink-faint)]">
              Share the link from your browser bar so friends join this exact session. Everyone sees the same roster in
              real time.
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:min-w-[200px] sm:items-end">
            <button
              type="button"
              onClick={onCopyInvite}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[color:var(--wax-red)]/45 bg-[color:var(--wax-red)]/10 px-5 text-sm font-semibold text-[color:var(--wax-red)] shadow-sm transition hover:bg-[color:var(--wax-red)]/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] sm:w-auto md:min-h-11 md:text-sm"
            >
              {copyDone ? (
                <Check className="h-4 w-4 text-[color:var(--wax-emerald)]" aria-hidden />
              ) : (
                <Copy className="h-4 w-4 text-[color:var(--wax-red)]/80" aria-hidden />
              )}
              {copyDone ? "Copied to clipboard" : "Copy invite link"}
            </button>
            {onCopySpectator && (
              <button
                type="button"
                onClick={onCopySpectator}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/80 px-4 text-xs font-medium text-[color:var(--ink-strong)] shadow-sm transition hover:bg-[color:var(--parchment-deep)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] sm:w-auto"
                title="Spectators join read-only. Useful while a match is in progress."
              >
                <Eye className="h-3.5 w-3.5 text-[color:var(--wax-gold)]" aria-hidden />
                Copy spectator link
              </button>
            )}
            <p className="text-center text-[11px] leading-snug text-[color:var(--ink-faint)] sm:text-right">
              Invite link seats new joiners; spectator link is read-only — useful once a match is in
              progress or the lobby is full.
            </p>
            {isSpectator && (
              <p className="text-center text-[11px] font-medium text-[color:var(--wax-gold)] sm:text-right">
                You&apos;re here as a spectator.
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[color:var(--paper-stroke)] pt-5">
          <span className="inline-flex items-center gap-2 rounded-full border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/80 px-3 py-2 text-xs font-medium text-[color:var(--ink-strong)] md:text-[11px]">
            <span
              className={`h-2 w-2 shrink-0 rounded-full ${
                status === "open"
                  ? "bg-[color:var(--wax-emerald)] shadow-[0_0_10px_rgba(44,107,58,0.5)]"
                  : status === "connecting"
                    ? "animate-pulse bg-[color:var(--wax-gold)]"
                    : "bg-[color:var(--wax-red)]"
              }`}
              aria-hidden
            />
            <Radio className="h-3.5 w-3.5 opacity-70" aria-hidden />
            {status === "open" ? "Connected" : status === "connecting" ? "Connecting…" : status}
          </span>
          <span className="inline-flex items-center gap-2 rounded-full border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/80 px-3 py-2 text-xs font-medium text-[color:var(--ink-strong)] md:text-[11px]">
            <Users className="h-3.5 w-3.5 text-[color:var(--ink-faint)]" aria-hidden />
            {playerCount} {playerCount === 1 ? "player" : "players"} in lobby
          </span>
          {error && (
            <span className="text-xs font-medium text-[color:var(--wax-red)] md:text-[11px]" role="alert">
              {error}
            </span>
          )}
        </div>
      </div>
    </motion.section>
  );
}

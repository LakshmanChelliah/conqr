"use client";

import { useState } from "react";
import { Users } from "lucide-react";
import type PartySocket from "partysocket";
import type { ClientToServerMessage, RoomSnapshot } from "@/types/game-room";

const PLAYER_ACCENT = [
  "border-red-500/35 bg-red-500/5 text-red-100 shadow-[inset_0_0_0_1px_rgba(239,68,68,0.12)]",
  "border-amber-500/35 bg-amber-500/5 text-amber-100 shadow-[inset_0_0_0_1px_rgba(234,179,8,0.12)]",
  "border-emerald-500/35 bg-emerald-500/5 text-emerald-100 shadow-[inset_0_0_0_1px_rgba(34,197,94,0.12)]",
  "border-violet-500/35 bg-violet-500/5 text-violet-100 shadow-[inset_0_0_0_1px_rgba(139,92,246,0.12)]",
  "border-blue-500/35 bg-blue-500/5 text-blue-100 shadow-[inset_0_0_0_1px_rgba(59,130,246,0.12)]",
  "border-fuchsia-500/35 bg-fuchsia-500/5 text-fuchsia-100 shadow-[inset_0_0_0_1px_rgba(217,70,239,0.12)]",
];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function send(socketRef: React.RefObject<PartySocket | null>, msg: ClientToServerMessage) {
  const s = socketRef.current;
  if (!s || s.readyState !== WebSocket.OPEN) return;
  s.send(JSON.stringify(msg));
}

type Props = {
  snapshot: RoomSnapshot;
  myConnectionId: string | null;
  pendingResumePlayerIndex?: number | null;
  socketRef: React.RefObject<PartySocket | null>;
};

export function InGameSquadRoster({
  snapshot,
  myConnectionId,
  pendingResumePlayerIndex = null,
  socketRef,
}: Props) {
  const [confirmForfeit, setConfirmForfeit] = useState(false);
  const { players, phase } = snapshot;

  const mySeat = (() => {
    if (myConnectionId) {
      const byConn = players.find((p) => p.connectionId === myConnectionId);
      if (byConn) return byConn;
    }
    if (pendingResumePlayerIndex !== null && pendingResumePlayerIndex !== undefined) {
      return players.find((p) => p.playerIndex === pendingResumePlayerIndex);
    }
    return undefined;
  })();
  const canForfeit =
    phase !== "lobby" &&
    phase !== "ended" &&
    mySeat?.status === "active";

  return (
    <>
      <section
        aria-labelledby="in-game-roster-heading"
        className="rounded-3xl border border-white/[0.08] bg-slate-900/45 p-5 shadow-lg shadow-black/25 ring-1 ring-white/[0.04] backdrop-blur-md md:p-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-slate-950/60 text-slate-400">
              <Users className="h-5 w-5" aria-hidden />
            </div>
            <div>
              <h2 id="in-game-roster-heading" className="text-base font-semibold tracking-tight text-slate-100 md:text-sm">
                Squad roster
              </h2>
              <p className="mt-0.5 text-sm text-slate-500 md:text-xs">Seats and status for this match.</p>
            </div>
          </div>
          {canForfeit && (
            <button
              type="button"
              onClick={() => setConfirmForfeit(true)}
              className="inline-flex min-h-12 w-full shrink-0 items-center justify-center rounded-xl border border-rose-500/40 bg-rose-950/50 px-5 text-sm font-semibold text-rose-100 transition hover:bg-rose-950/75 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-400/50 md:min-h-11 md:text-sm sm:w-auto"
            >
              Forfeit match
            </button>
          )}
        </div>
        <ul className="mt-4 flex flex-col gap-3">
          {players.map((p) => {
            const isYou =
              (myConnectionId !== null && p.connectionId === myConnectionId) ||
              (pendingResumePlayerIndex !== null && pendingResumePlayerIndex === p.playerIndex);
            /** Match host seat: join order host is always player index 0 after start. */
            const isHost = p.playerIndex === 0;
            const label = p.displayName.length > 0 ? p.displayName : isYou ? "Set your callsign" : "Recruit";
            const badge = p.displayName.length > 0 ? p.displayName : isYou ? "?" : "R";
            const accent = PLAYER_ACCENT[p.colorIndex % PLAYER_ACCENT.length];
            const statusLabel =
              p.status === "eliminated"
                ? "Eliminated"
                : p.status === "forfeited"
                  ? "Forfeited"
                  : p.status === "disconnected"
                    ? "Reconnecting"
                    : "Active";
            return (
              <li
                key={p.connectionId || `seat-${p.playerIndex}`}
                className={`flex min-h-14 items-center gap-4 rounded-xl border px-4 py-3 md:min-h-[52px] ${accent}`}
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-black/30 font-mono text-base font-bold text-white/90 md:h-11 md:w-11 md:text-sm">
                  {initials(badge === "?" ? "?" : badge)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-medium text-slate-100 md:text-sm">{label}</p>
                  <p className="font-mono text-xs text-slate-500/90 md:text-[10px]">
                    {isYou ? "You · this browser" : "Linked"} · {statusLabel}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {isHost && (
                    <span className="rounded-md border border-amber-400/30 bg-amber-500/10 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-amber-200 md:py-0.5 md:text-[10px]">
                      Host
                    </span>
                  )}
                  {isYou && (
                    <span className="rounded-md border border-cyan-400/30 bg-cyan-500/10 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-cyan-300 md:text-[10px]">
                      You
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {confirmForfeit && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forfeit-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-slate-950/95 p-6 shadow-[0_0_40px_-10px_rgba(251,113,133,0.35)]">
            <p id="forfeit-title" className="text-xl font-semibold text-rose-100 md:text-lg">
              Forfeit this match?
            </p>
            <p className="mt-3 text-base leading-relaxed text-slate-400 md:text-sm">
              You will stop playing. Your territories stay on the board until others capture them. This cannot
              be undone.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setConfirmForfeit(false)}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-slate-600/50 bg-slate-900/80 px-5 text-base font-semibold text-slate-100 transition hover:bg-slate-800/90 md:min-h-11 md:text-sm sm:w-auto"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  send(socketRef, { type: "forfeit" });
                  setConfirmForfeit(false);
                }}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-rose-500/50 bg-rose-500/20 px-5 text-base font-semibold text-rose-100 transition hover:bg-rose-500/30 md:min-h-11 md:text-sm sm:w-auto"
              >
                Yes, forfeit
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

"use client";

import { motion } from "framer-motion";
import { Edit3, Loader2, Shield, Users } from "lucide-react";
import { PLAYER_TERRITORY_FILLS } from "@/lib/player-colors";
import { initials } from "@/lib/room-header-copy";
import type { RoomSnapshot } from "@/types/game-room";
import { LOBBY_WIDGET, PLAYER_ACCENT } from "./lobby-styles";

type Props = {
  snapshot: RoomSnapshot;
  myConnectionId: string | null;
  status: "connecting" | "open" | "closed" | "error";
  onEditSeat: () => void;
};

export function LobbyRoster({ snapshot, myConnectionId, status, onEditSeat }: Props) {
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
          <span className="inline-flex items-center rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-emerald-200/90">
            Squad
          </span>
          <span className="text-xs font-medium text-slate-500">Who&apos;s here</span>
        </div>
        {status === "connecting" && (
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-slate-950/60 px-2.5 py-1 text-[11px] text-slate-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
            Syncing…
          </span>
        )}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-slate-950/60 text-emerald-400/90">
          <Shield className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="lobby-roster-heading" className="text-base font-semibold text-slate-100">
            Squad roster
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">Live list: updates when players join or save their profile.</p>
        </div>
      </div>
      <ul
        className="mt-5 flex flex-col gap-2.5 lg:min-h-0 lg:flex-1 lg:max-h-[min(55vh,32rem)] lg:overflow-y-auto lg:pr-1"
        aria-label="Players in lobby"
      >
        {snapshot.players.length === 0 ? (
          <li className="rounded-xl border border-dashed border-white/12 bg-slate-950/35 px-4 py-10 text-center">
            <Users className="mx-auto h-8 w-8 text-slate-600" aria-hidden />
            <p className="mt-3 text-sm font-medium text-slate-400">No one here yet</p>
            <p className="mt-1 text-xs text-slate-600">Share the invite link: players appear as they connect.</p>
          </li>
        ) : (
          snapshot.players.map((p) => {
            const isYou = myConnectionId !== null && p.connectionId === myConnectionId;
            const isHostPlayer = snapshot.hostConnectionId === p.connectionId;
            const label = p.displayName.length > 0 ? p.displayName : isYou ? "Set your callsign" : "Recruit";
            const accent = PLAYER_ACCENT[p.colorIndex % PLAYER_ACCENT.length];
            const badge = p.displayName.length > 0 ? p.displayName : isYou ? "?" : "R";
            const ready = p.profileApplied === true;
            return (
              <li
                key={p.connectionId || `seat-${p.playerIndex}`}
                className={`flex min-h-[56px] items-center gap-3 rounded-xl border px-3 py-2.5 transition hover:border-white/15 sm:gap-4 sm:px-4 ${accent}`}
              >
                <div
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-black/20 bg-black/35 font-mono text-sm font-bold text-white/95 shadow-inner"
                  style={{
                    boxShadow: `inset 0 0 0 1px ${PLAYER_TERRITORY_FILLS[p.colorIndex % 6]}40`,
                  }}
                >
                  {initials(badge === "?" ? "?" : badge)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-slate-100">{label}</p>
                  <p className="mt-0.5 font-mono text-[10px] tracking-wide text-slate-500/95">
                    {isYou ? "You · this browser" : "Connected"}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5 sm:flex-col sm:items-end">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                      ready
                        ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                        : "border-slate-500/35 bg-slate-800/60 text-slate-400"
                    }`}
                  >
                    {ready ? "Ready" : "Pending"}
                  </span>
                  <div className="flex flex-wrap justify-end gap-1">
                    {isHostPlayer && (
                      <span className="rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-200">
                        Host
                      </span>
                    )}
                    {isYou && (
                      <span className="rounded-md border border-cyan-400/35 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-cyan-200">
                        You
                      </span>
                    )}
                  </div>
                  {isYou && (
                    <button
                      type="button"
                      onClick={onEditSeat}
                      className="inline-flex items-center gap-1 rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-cyan-100 transition hover:bg-cyan-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500/55"
                    >
                      <Edit3 className="h-3 w-3" aria-hidden />
                      {ready ? "Edit" : "Set up"}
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

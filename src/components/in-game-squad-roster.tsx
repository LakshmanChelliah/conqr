"use client";

import { useState } from "react";
import { Layers, Users, Volume2, VolumeX } from "lucide-react";
import type PartySocket from "partysocket";
import { EmoteBubble } from "@/components/emote-bubble";
import type { ActiveEmote } from "@/lib/active-emotes";
import { PLAYER_TERRITORY_FILLS } from "@/lib/player-colors";
import { initials as initialsFromName } from "@/lib/room-header-copy";
import type { ClientToServerMessage, RoomSnapshot } from "@/types/game-room";
import { PLAYER_ACCENT } from "@/components/lobby/lobby-styles";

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
  /** Most recent visible emote per playerIndex; consumer keeps the freshness logic. */
  activeEmotes?: ReadonlyMap<number, ActiveEmote>;
  mutedSeats?: ReadonlySet<number>;
  onToggleMute?: (playerIndex: number) => void;
};

export function InGameSquadRoster({
  snapshot,
  myConnectionId,
  pendingResumePlayerIndex = null,
  socketRef,
  activeEmotes,
  mutedSeats,
  onToggleMute,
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
        className="parchment-surface rounded-3xl p-5 md:p-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/80 text-[color:var(--ink-faint)]">
              <Users className="h-5 w-5" aria-hidden />
            </div>
            <div>
              <h2
                id="in-game-roster-heading"
                className="display-serif text-base font-semibold tracking-tight text-[color:var(--ink-strong)] md:text-sm"
              >
                Squad roster
              </h2>
              <p className="mt-0.5 text-sm text-[color:var(--ink-faint)] md:text-xs">
                Seats and status for this match.
              </p>
            </div>
          </div>
          {canForfeit && (
            <button
              type="button"
              onClick={() => setConfirmForfeit(true)}
              className="inline-flex min-h-12 w-full shrink-0 items-center justify-center rounded-xl border border-[color:var(--wax-red)]/45 bg-[color:var(--wax-red)]/10 px-5 text-sm font-semibold text-[color:var(--wax-red)] transition hover:bg-[color:var(--wax-red)]/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] md:min-h-11 md:text-sm sm:w-auto"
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
            const swatch = PLAYER_TERRITORY_FILLS[p.colorIndex % 6];
            const statusLabel =
              p.status === "eliminated"
                ? "Eliminated"
                : p.status === "forfeited"
                  ? "Forfeited"
                  : p.status === "disconnected"
                    ? "Reconnecting"
                    : "Active";
            const emote = activeEmotes?.get(p.playerIndex);
            const muted = mutedSeats?.has(p.playerIndex) ?? false;
            return (
              <li
                key={p.connectionId || `seat-${p.playerIndex}`}
                className={`relative flex min-h-14 items-center gap-4 rounded-xl border px-4 py-3 md:min-h-[52px] ${accent}`}
              >
                <div className="relative">
                  <div
                    className="display-serif flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 font-mono text-base font-bold text-[color:var(--parchment-bg)] shadow-inner md:h-11 md:w-11 md:text-sm"
                    style={{
                      backgroundColor: swatch.replace(/0\.\d+/, "0.92"),
                      borderColor: "rgba(40, 22, 10, 0.55)",
                      boxShadow: "inset 0 1px 0 rgba(255, 246, 220, 0.25), 0 1px 4px rgba(40, 22, 10, 0.35)",
                    }}
                  >
                    {initialsFromName(badge === "?" ? "?" : badge)}
                  </div>
                  <div className="absolute -right-2 -top-2 z-[1]">
                    <EmoteBubble
                      emoteId={emote?.emoteId ?? null}
                      emoteKey={emote?.key ?? null}
                      colorIndex={p.colorIndex}
                      size="sm"
                    />
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-base font-medium text-[color:var(--ink-strong)] md:text-sm">{label}</p>
                  <p className="font-mono text-xs text-[color:var(--ink-faint)] md:text-[10px]">
                    {isYou ? "You · this browser" : "Linked"} · {statusLabel}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  {isHost && (
                    <span className="rounded-md border border-[color:var(--wax-gold)]/45 bg-[color:var(--wax-gold)]/15 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-[color:var(--wax-gold)] md:py-0.5 md:text-[10px]">
                      Host
                    </span>
                  )}
                  {isYou && (
                    <span className="rounded-md border border-[color:var(--wax-red)]/45 bg-[color:var(--wax-red)]/12 px-2 py-1 text-xs font-semibold uppercase tracking-wide text-[color:var(--wax-red)] md:text-[10px]">
                      You
                    </span>
                  )}
                  {snapshot.gameRules?.cardsEnabled && snapshot.cardCounts && snapshot.cardCounts[p.playerIndex] !== undefined && phase !== "lobby" && (
                    <span
                      className="inline-flex items-center gap-1 rounded-md border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/70 px-2 py-1 font-mono text-xs text-[color:var(--ink-strong)] md:py-0.5 md:text-[10px]"
                      title={`${snapshot.cardCounts[p.playerIndex]} card${snapshot.cardCounts[p.playerIndex] === 1 ? "" : "s"} in hand`}
                    >
                      <Layers className="h-3 w-3" aria-hidden />
                      {snapshot.cardCounts[p.playerIndex]}
                    </span>
                  )}
                  {!isYou && onToggleMute && (
                    <button
                      type="button"
                      onClick={() => onToggleMute(p.playerIndex)}
                      aria-pressed={muted}
                      aria-label={muted ? `Unmute emotes from ${label}` : `Mute emotes from ${label}`}
                      className={`mt-1 inline-flex h-7 w-7 items-center justify-center rounded-md border transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] ${
                        muted
                          ? "border-[color:var(--wax-red)]/55 bg-[color:var(--wax-red)]/15 text-[color:var(--wax-red)] hover:bg-[color:var(--wax-red)]/25"
                          : "border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/70 text-[color:var(--ink-faint)] hover:text-[color:var(--ink-strong)]"
                      }`}
                    >
                      {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {confirmForfeit && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-[color:var(--ink-strong)]/55 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forfeit-title"
        >
          <div className="parchment-surface-strong w-full max-w-md rounded-2xl p-6">
            <p id="forfeit-title" className="display-serif text-xl font-semibold text-[color:var(--wax-red)] md:text-lg">
              Forfeit this match?
            </p>
            <p className="mt-3 text-base leading-relaxed text-[color:var(--ink-faint)] md:text-sm">
              You will stop playing. Your territories stay on the board until others capture them. This cannot
              be undone.
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setConfirmForfeit(false)}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)] px-5 text-base font-semibold text-[color:var(--ink-strong)] transition hover:bg-[color:var(--parchment-deep)] md:min-h-11 md:text-sm sm:w-auto"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  send(socketRef, { type: "forfeit" });
                  setConfirmForfeit(false);
                }}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-[color:var(--wax-red)] bg-[color:var(--wax-red)] px-5 text-base font-semibold text-[color:var(--parchment-bg)] shadow-[0_4px_14px_-6px_rgba(155,28,28,0.45)] transition hover:bg-[color:var(--wax-red-bright)] md:min-h-11 md:text-sm sm:w-auto"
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

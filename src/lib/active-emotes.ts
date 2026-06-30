/**
 * Pure transforms over the raw emote ring buffer.
 *
 * `useGameSocket` exposes append-only events; consumers want the *currently
 * visible* emote per seat (one bubble per player at a time, expiring after
 * `ACTIVE_EMOTE_TTL_MS`). Computing this from the ring buffer keeps the
 * hook tiny and avoids bespoke per-feature state.
 */
import type { EmoteEvent } from "@/hooks/use-game-socket";

export const ACTIVE_EMOTE_TTL_MS = 3000;

export type ActiveEmote = EmoteEvent;

/** Latest unmuted event per playerIndex that is still within the TTL window. */
export function activeEmotesByPlayer(
  events: readonly EmoteEvent[],
  nowMs: number,
  mutedSeats: ReadonlySet<number>
): Map<number, ActiveEmote> {
  const out = new Map<number, ActiveEmote>();
  for (const evt of events) {
    if (mutedSeats.has(evt.playerIndex)) continue;
    if (nowMs - evt.atMs > ACTIVE_EMOTE_TTL_MS) continue;
    out.set(evt.playerIndex, evt);
  }
  return out;
}

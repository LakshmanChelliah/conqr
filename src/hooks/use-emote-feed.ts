"use client";

import { useEffect, useMemo, useState } from "react";
import type { EmoteEvent } from "@/hooks/use-game-socket";
import { ACTIVE_EMOTE_TTL_MS, activeEmotesByPlayer, type ActiveEmote } from "@/lib/active-emotes";

const TICK_INTERVAL_MS = 250;

/**
 * Re-renders consumers when an emote enters or leaves the visible window.
 * The TTL is short (`ACTIVE_EMOTE_TTL_MS`) so a `TICK_INTERVAL_MS` tick is
 * plenty: it does not chase frame-perfect animation, just keeps the bubble
 * visible until the burst finishes then drops it.
 *
 * The "now" value lives in state instead of being read at render time so the
 * hook is pure: a given snapshot of state always yields the same active map.
 * `Date.now()` is only invoked inside effects.
 */
export function useEmoteFeed(
  events: readonly EmoteEvent[],
  mutedSeats: ReadonlySet<number>
): Map<number, ActiveEmote> {
  const [now, setNow] = useState<number>(() => 0);

  useEffect(() => {
    if (events.length === 0) {
      /* eslint-disable-next-line react-hooks/set-state-in-effect -- snapshot-driven reset */
      setNow(0);
      return;
    }
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), TICK_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [events]);

  return useMemo(
    () => activeEmotesByPlayer(events, now, mutedSeats),
    [events, mutedSeats, now]
  );
}

export { ACTIVE_EMOTE_TTL_MS };

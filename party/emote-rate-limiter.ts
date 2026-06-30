/**
 * Pure, dependency-free emote rate limiter. Extracted from `party/index.ts`
 * so it can be unit tested without spinning up a PartyKit room.
 *
 * Tracks a sliding window of recent timestamps per `seatKey` and enforces a
 * cap. Old timestamps are evicted on every check so the underlying map never
 * grows unbounded.
 *
 * Semantics:
 * - `accept` returns `true` and records the new timestamp when the seat has
 *   fewer than `max` events in the trailing `windowMs`.
 * - `accept` returns `false` (and does **not** record) when the seat is at
 *   or above the cap inside the window. Evictions still run so a follow-up
 *   call after `windowMs` passes will accept again.
 * - `clear` wipes all per-seat state — used when a match starts / returns to
 *   lobby so seat keys don't bleed across phases.
 */

export type EmoteRateLimiterOptions = {
  windowMs: number;
  max: number;
};

export type EmoteRateLimiter = {
  readonly options: EmoteRateLimiterOptions;
  accept(seatKey: string, nowMs: number): boolean;
  /** Test/inspection helper: how many timestamps are currently tracked. */
  size(seatKey: string): number;
  clear(): void;
};

export function createEmoteRateLimiter(options: EmoteRateLimiterOptions): EmoteRateLimiter {
  const store = new Map<string, number[]>();

  return {
    options,
    accept(seatKey, nowMs) {
      const arr = store.get(seatKey);
      const cutoff = nowMs - options.windowMs;
      const recent = arr ? arr.filter((t) => t > cutoff) : [];
      if (recent.length >= options.max) {
        if (recent.length !== arr?.length) store.set(seatKey, recent);
        return false;
      }
      recent.push(nowMs);
      store.set(seatKey, recent);
      return true;
    },
    size(seatKey) {
      return store.get(seatKey)?.length ?? 0;
    },
    clear() {
      store.clear();
    },
  };
}

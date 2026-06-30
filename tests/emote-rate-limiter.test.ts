/**
 * Unit tests for the emote rate limiter.
 *
 * The limiter is the only piece of emote-handling logic worth testing in
 * isolation — the rest of the path (parsing + broadcast) is straight pipe
 * work that integration tests against PartyKit would cover better than a
 * fake server here.
 */
import { describe, expect, it } from "vitest";
import { createEmoteRateLimiter } from "../party/emote-rate-limiter";

describe("createEmoteRateLimiter", () => {
  it("accepts up to `max` events inside the window", () => {
    const limiter = createEmoteRateLimiter({ windowMs: 10_000, max: 4 });
    expect(limiter.accept("seat", 1_000)).toBe(true);
    expect(limiter.accept("seat", 2_000)).toBe(true);
    expect(limiter.accept("seat", 3_000)).toBe(true);
    expect(limiter.accept("seat", 4_000)).toBe(true);
    expect(limiter.size("seat")).toBe(4);
  });

  it("rejects when the seat is over cap inside the window", () => {
    const limiter = createEmoteRateLimiter({ windowMs: 10_000, max: 4 });
    for (let i = 0; i < 4; i++) limiter.accept("seat", 1_000 + i);
    expect(limiter.accept("seat", 1_500)).toBe(false);
    expect(limiter.accept("seat", 9_999)).toBe(false);
    // Rejected calls must not be recorded — still 4 timestamps after rejections.
    expect(limiter.size("seat")).toBe(4);
  });

  it("re-accepts once old timestamps fall out of the window", () => {
    const limiter = createEmoteRateLimiter({ windowMs: 10_000, max: 4 });
    for (let i = 0; i < 4; i++) limiter.accept("seat", 1_000 + i);
    expect(limiter.accept("seat", 1_500)).toBe(false);

    // Step past the window so the first batch evicts. cutoff = now - windowMs;
    // a timestamp strictly greater than cutoff survives. With now=15_000 and
    // window=10_000 the cutoff is 5_000, so all 1_00x timestamps drop.
    expect(limiter.accept("seat", 15_000)).toBe(true);
    expect(limiter.size("seat")).toBe(1);
  });

  it("evicts only the timestamps older than the window, keeping fresh ones", () => {
    const limiter = createEmoteRateLimiter({ windowMs: 10_000, max: 4 });
    limiter.accept("seat", 1_000);
    limiter.accept("seat", 1_500);
    limiter.accept("seat", 8_000);
    limiter.accept("seat", 9_500);
    expect(limiter.size("seat")).toBe(4);

    // 11_001 - 10_000 = 1_001 cutoff. Only 1_000 drops; the other three remain.
    expect(limiter.accept("seat", 11_001)).toBe(true);
    expect(limiter.size("seat")).toBe(4);
  });

  it("tracks seats independently", () => {
    const limiter = createEmoteRateLimiter({ windowMs: 10_000, max: 2 });
    expect(limiter.accept("a", 0)).toBe(true);
    expect(limiter.accept("a", 1)).toBe(true);
    expect(limiter.accept("a", 2)).toBe(false);

    // `b` still has full budget and is unaffected by `a`'s exhaustion.
    expect(limiter.accept("b", 2)).toBe(true);
    expect(limiter.accept("b", 3)).toBe(true);
    expect(limiter.accept("b", 4)).toBe(false);
  });

  it("clear() drops all tracked seats", () => {
    const limiter = createEmoteRateLimiter({ windowMs: 10_000, max: 1 });
    expect(limiter.accept("a", 0)).toBe(true);
    expect(limiter.accept("a", 1)).toBe(false);
    limiter.clear();
    expect(limiter.size("a")).toBe(0);
    expect(limiter.accept("a", 2)).toBe(true);
  });

  it("does not mutate the seat's array on rejection (no negative ratchet)", () => {
    const limiter = createEmoteRateLimiter({ windowMs: 10_000, max: 3 });
    for (let i = 0; i < 3; i++) limiter.accept("seat", 1_000 + i);
    expect(limiter.size("seat")).toBe(3);
    // Many rejections in a row should not lower (or raise) the count.
    for (let i = 0; i < 20; i++) limiter.accept("seat", 1_100 + i);
    expect(limiter.size("seat")).toBe(3);
  });
});

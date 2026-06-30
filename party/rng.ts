/**
 * Tiny seeded RNG used for card shuffling and mission dealing. Mulberry32 is
 * fast, deterministic, and good enough for non-cryptographic gameplay use.
 * The default seed comes from `crypto.getRandomValues` so unseeded matches
 * still feel random, but tests can pass any number for repeatability.
 */
export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return function rng(): number {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cryptographic seed when none is supplied by the caller. */
export function nonceSeed(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0]!;
}

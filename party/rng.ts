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

/**
 * Hashes an arbitrary string to a stable 32-bit unsigned integer using the
 * FNV-1a algorithm. Used to convert a host-provided seed string (e.g.
 * "spring-of-72") into a numeric seed for `mulberry32`. Deterministic across
 * runs and environments — the same string always returns the same int.
 */
export function hashSeedString(input: string): number {
  let h = 0x811c9dc5; // FNV offset basis (32-bit)
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193); // FNV prime (32-bit)
  }
  return h >>> 0;
}

/**
 * Resolves a host's seed input into a numeric seed: hashes a non-empty string,
 * otherwise falls back to `nonceSeed()`. Centralised so the engine + bot RNG
 * both derive seeds the same way.
 */
export function resolveMatchSeed(input: string | undefined): number {
  const trimmed = (input ?? "").trim();
  if (trimmed.length === 0) return nonceSeed();
  return hashSeedString(trimmed);
}

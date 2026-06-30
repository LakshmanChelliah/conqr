/**
 * Risk cards: deck construction, deterministic territory symbols, set validity,
 * and bonus math. Pure functions only — the authoritative deck lives on
 * `GameSession` and is mutated by the engine reducers.
 *
 * Card pool: 42 territory cards (one per territory) + 2 wilds = 44 cards.
 * Symbols on territory cards are derived deterministically from the territory
 * id hash so the distribution is stable and rounds out to roughly 14/14/14.
 */
import { TERRITORY_IDS } from "../src/data/risk-board";
import type { Card, CardSetMode, CardSymbol } from "../src/types/game-room";

/** Stable 32-bit FNV-1a hash; deterministic, no Math.random / crypto. */
function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = (hash + ((hash << 1) + (hash << 4) + (hash << 7) + (hash << 8) + (hash << 24))) >>> 0;
  }
  return hash >>> 0;
}

const TERRITORY_SYMBOLS: ReadonlyArray<Exclude<CardSymbol, "wild">> = [
  "infantry",
  "cavalry",
  "artillery",
];

/**
 * Deterministic symbol for a territory id. Picks 1 of 3 symbols based on the
 * FNV hash modulo 3 — stable, no engine-visible state, and roughly balanced
 * across the 42 territories (≈14 per symbol).
 */
export function symbolForTerritory(territoryId: string): Exclude<CardSymbol, "wild"> {
  return TERRITORY_SYMBOLS[fnv1a(territoryId) % TERRITORY_SYMBOLS.length]!;
}

/**
 * Builds a fresh 44-card deck in canonical order. Callers shuffle with their
 * own seeded RNG so order is reproducible per match.
 */
export function buildDeck(): Card[] {
  const cards: Card[] = TERRITORY_IDS.map<Card>((tid) => ({
    id: `t:${tid}`,
    kind: "territory",
    territoryId: tid,
    symbol: symbolForTerritory(tid),
  }));
  cards.push({ id: "w:1", kind: "wild", symbol: "wild" });
  cards.push({ id: "w:2", kind: "wild", symbol: "wild" });
  return cards;
}

/**
 * In-place Fisher–Yates shuffle. Caller is responsible for the RNG (so seeded
 * runs and tests stay deterministic).
 */
export function shuffleInPlace<T>(arr: T[], rng: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    if (j !== i) {
      const tmp = arr[i]!;
      arr[i] = arr[j]!;
      arr[j] = tmp;
    }
  }
  return arr;
}

/** Result of validating a candidate 3-card set. */
export type SetValidation =
  | { ok: true; symbols: CardSymbol[] }
  | { ok: false; reason: string };

/**
 * Validates a Risk set. A valid set is exactly three cards meeting any one of:
 *   - All three symbols identical (and not all wild)
 *   - One of each non-wild symbol (infantry/cavalry/artillery)
 *   - Two same-symbol non-wild cards plus a wild
 *   - One same-symbol non-wild + two wilds → counts as "three same"
 *
 * Three wilds is allowed (treated as "all same"); two of two different
 * non-wilds plus a wild is not (the wild cannot complete two different
 * symbols at once).
 */
export function validateSet(cards: Card[]): SetValidation {
  if (cards.length !== 3) return { ok: false, reason: "Need exactly 3 cards." };
  const ids = new Set(cards.map((c) => c.id));
  if (ids.size !== 3) return { ok: false, reason: "Duplicate cards." };

  const wilds = cards.filter((c) => c.kind === "wild").length;
  const nonWilds = cards.filter((c) => c.kind === "territory") as Array<
    Extract<Card, { kind: "territory" }>
  >;
  const symbols = nonWilds.map((c) => c.symbol);

  if (wilds === 3) {
    return { ok: true, symbols: ["wild", "wild", "wild"] };
  }
  if (wilds === 2) {
    return { ok: true, symbols: [symbols[0]!, "wild", "wild"] };
  }
  if (wilds === 1) {
    if (symbols[0] === symbols[1]) {
      return { ok: true, symbols: [symbols[0]!, symbols[1]!, "wild"] };
    }
    return {
      ok: false,
      reason: "A wild only completes a same-symbol pair.",
    };
  }
  // wilds === 0
  if (symbols[0] === symbols[1] && symbols[1] === symbols[2]) {
    return { ok: true, symbols };
  }
  const distinct = new Set(symbols);
  if (distinct.size === 3) return { ok: true, symbols };
  return { ok: false, reason: "Invalid set." };
}

/** Classic Risk progression: 4, 6, 8, 10, 12, 15, +5 per subsequent trade. */
const CLASSIC_PROGRESSION: ReadonlyArray<number> = [4, 6, 8, 10, 12, 15];

/**
 * Bonus armies awarded for a *valid* set, given how many full sets have been
 * traded earlier in the match. `setsTradedSoFar` is 0 for the first trade,
 * 1 for the second, etc.
 */
export function setBonus(mode: CardSetMode, setsTradedSoFar: number): number {
  if (mode === "fixed") return 8;
  if (setsTradedSoFar < CLASSIC_PROGRESSION.length) {
    return CLASSIC_PROGRESSION[setsTradedSoFar]!;
  }
  const overflow = setsTradedSoFar - (CLASSIC_PROGRESSION.length - 1);
  return CLASSIC_PROGRESSION[CLASSIC_PROGRESSION.length - 1]! + 5 * overflow;
}

/**
 * Forced trade threshold. Risk rules: a player whose hand reaches `≥ 5` at
 * the start of their reinforce sub-phase must trade.
 */
export const FORCED_TRADE_HAND_SIZE = 5;

/** True when a hand of this size is required to trade before reinforce begins. */
export function mustForceTrade(handSize: number): boolean {
  return handSize >= FORCED_TRADE_HAND_SIZE;
}

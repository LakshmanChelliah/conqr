/**
 * Client-side card helpers. Set validity logic mirrors `party/cards.ts` so the
 * UI can pre-validate before sending `tradeCards`; the server remains
 * authoritative.
 */
import type { Card, CardSetMode, CardSymbol } from "@/types/game-room";

/** Pure copy of `validateSet` from the engine, kept tiny for the client. */
export function isValidSet(cards: Card[]): boolean {
  if (cards.length !== 3) return false;
  const ids = new Set(cards.map((c) => c.id));
  if (ids.size !== 3) return false;
  const wilds = cards.filter((c) => c.kind === "wild").length;
  const nonWilds = cards.filter((c) => c.kind === "territory") as Array<
    Extract<Card, { kind: "territory" }>
  >;
  const symbols = nonWilds.map((c) => c.symbol) as CardSymbol[];
  if (wilds === 3) return true;
  if (wilds === 2) return true;
  if (wilds === 1) {
    return symbols[0] === symbols[1];
  }
  if (symbols[0] === symbols[1] && symbols[1] === symbols[2]) return true;
  if (new Set(symbols).size === 3) return true;
  return false;
}

/**
 * Enumerates all valid 3-card sets in the given hand, returned as arrays of
 * card ids (sorted alphabetically to give the UI stable React keys).
 */
export function findValidSets(hand: Card[]): [string, string, string][] {
  const out: [string, string, string][] = [];
  const n = hand.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        const trio = [hand[i]!, hand[j]!, hand[k]!];
        if (isValidSet(trio)) {
          const ids = [trio[0]!.id, trio[1]!.id, trio[2]!.id].sort() as [string, string, string];
          out.push(ids);
        }
      }
    }
  }
  return out;
}

const CLASSIC: ReadonlyArray<number> = [4, 6, 8, 10, 12, 15];

/** Mirror of the engine's `setBonus`; used to preview the next bonus in the UI. */
export function previewSetBonus(mode: CardSetMode, setsTradedSoFar: number): number {
  if (mode === "fixed") return 8;
  if (setsTradedSoFar < CLASSIC.length) return CLASSIC[setsTradedSoFar]!;
  return CLASSIC[CLASSIC.length - 1]! + 5 * (setsTradedSoFar - (CLASSIC.length - 1));
}

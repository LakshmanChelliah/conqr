/**
 * Tiny helper isolated from the policy file so the policy stays focused on
 * decision-making. `findValidSet` searches a hand for the first valid Risk
 * card combination; bot.ts calls it when the forced-trade gate fires or a
 * Veteran/General opportunistically empties hand.
 */
import { validateSet } from "./cards";
import type { Card } from "../src/types/game-room";

export type FoundSet = {
  ids: [string, string, string];
};

/**
 * Returns the lexicographically first valid 3-card set in the hand, or null
 * if none exists. Deterministic given the hand order so testing is stable.
 */
export function findValidSet(hand: Card[]): FoundSet | null {
  if (hand.length < 3) return null;
  const n = hand.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      for (let k = j + 1; k < n; k++) {
        const trio = [hand[i]!, hand[j]!, hand[k]!];
        if (validateSet(trio).ok) {
          return { ids: [trio[0]!.id, trio[1]!.id, trio[2]!.id] };
        }
      }
    }
  }
  return null;
}

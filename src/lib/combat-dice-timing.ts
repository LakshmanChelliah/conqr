/**
 * Single source of truth for combat dice roll / reveal timing.
 * Keep in sync with {@link BattleDice}.
 */
export const COMBAT_DICE_ROLL_MS = { normal: 800, turbo: 700 } as const;

export const COMBAT_DICE_STAGGER_SINGLE_S = 0.08;

/** Approximate time for spring settle after the last staggered die reveals. */
export const COMBAT_DICE_SPRING_SETTLE_MS = 280;

type RolledDice = { attackerRolls: number[]; defenderRolls: number[]; fromTurbo?: boolean };

/** When the last die has landed: the board shows losses and captures from here. */
export function combatDiceRevealMs(combat: RolledDice, prefersReducedMotion: boolean | null): number {
  if (prefersReducedMotion === true || combat.attackerRolls.length === 0) return 0;
  const n = combat.attackerRolls.length + combat.defenderRolls.length;
  const rollMs = combat.fromTurbo ? COMBAT_DICE_ROLL_MS.turbo : COMBAT_DICE_ROLL_MS.normal;
  const staggerMs = combat.fromTurbo ? 0 : Math.max(0, n - 1) * COMBAT_DICE_STAGGER_SINGLE_S * 1000;
  return Math.round(rollMs + staggerMs);
}

/**
 * Delay before battle feedback (screen shake, red flash) so it runs after dice
 * finish rolling and the reveal spring has mostly settled.
 */
export function combatDiceFeedbackDelayMs(combat: RolledDice, prefersReducedMotion: boolean | null): number {
  const revealMs = combatDiceRevealMs(combat, prefersReducedMotion);
  return revealMs === 0 ? 0 : revealMs + COMBAT_DICE_SPRING_SETTLE_MS;
}

/** Extra wait after dice + battle feedback before showing the game-over dialog (screen shake, flash). */
export const GAME_OVER_MODAL_BUFFER_MS = 1000;

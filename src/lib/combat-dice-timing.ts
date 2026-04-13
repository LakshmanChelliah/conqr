/**
 * Single source of truth for combat dice roll / reveal timing.
 * Keep in sync with {@link CombatDiceOverlay}.
 */
export const COMBAT_DICE_ROLL_MS = { normal: 800, turbo: 480 } as const;

export const COMBAT_DICE_STAGGER_SINGLE_S = 0.08;

/** Approximate time for spring settle after the last staggered die reveals. */
export const COMBAT_DICE_SPRING_SETTLE_MS = 280;

/**
 * Delay before battle feedback (screen shake, red flash) so it runs after dice
 * finish rolling and the reveal spring has mostly settled.
 */
export function combatDiceFeedbackDelayMs(
  combat: { attackerRolls: number[]; defenderRolls: number[]; fromTurbo?: boolean },
  prefersReducedMotion: boolean | null
): number {
  if (prefersReducedMotion === true) return 0;
  if (combat.attackerRolls.length === 0) return 0;
  const n = combat.attackerRolls.length + combat.defenderRolls.length;
  const rollMs = combat.fromTurbo ? COMBAT_DICE_ROLL_MS.turbo : COMBAT_DICE_ROLL_MS.normal;
  const staggerMs = combat.fromTurbo ? 0 : Math.max(0, n - 1) * COMBAT_DICE_STAGGER_SINGLE_S * 1000;
  return Math.round(rollMs + staggerMs + COMBAT_DICE_SPRING_SETTLE_MS);
}

/** Extra wait after dice + battle feedback before showing the game-over dialog (screen shake, flash). */
export const GAME_OVER_MODAL_BUFFER_MS = 1000;

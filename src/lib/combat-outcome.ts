import type { LastCombat } from "@/types/game-room";

export type LocalBattleOutcome = "win" | "lose" | "tie" | "none";

/** Who won the dice exchange for the local player (spectators → none). */
export function localBattleOutcome(
  combat: LastCombat | null | undefined,
  myPlayerIndex: number | null
): LocalBattleOutcome {
  if (!combat || myPlayerIndex === null) return "none";
  if (combat.attackerRolls.length === 0) return "none";
  const atk = combat.attackerPlayerIndex;
  const def = combat.defenderPlayerIndex;
  if (atk === undefined || def === undefined) return "none";
  if (myPlayerIndex !== atk && myPlayerIndex !== def) return "none";

  const isAttacker = myPlayerIndex === atk;
  if (combat.captured) return isAttacker ? "win" : "lose";

  const al = combat.attackerLoss ?? 0;
  const dl = combat.defenderLoss ?? 0;
  if (al === dl) return "tie";
  if (al < dl) return isAttacker ? "win" : "lose";
  return isAttacker ? "lose" : "win";
}

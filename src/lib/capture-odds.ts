/**
 * Exact chance that an attacker who keeps rolling takes a region.
 *
 * Mirrors the dice rules in `party/risk-engine.ts`: the attacker rolls up to
 * three dice and must leave one army behind, the defender rolls up to two, and
 * ties go to the defender. Display only, the server still rolls the real dice.
 */

type RoundOdds = readonly { attackerLoss: number; defenderLoss: number; p: number }[];

function enumerateRolls(dice: number): number[][] {
  let out: number[][] = [[]];
  for (let d = 0; d < dice; d++) {
    out = out.flatMap((r) => [1, 2, 3, 4, 5, 6].map((v) => [...r, v]));
  }
  return out.map((r) => r.sort((a, b) => b - a));
}

const roundCache = new Map<string, RoundOdds>();

function roundOdds(attackDice: number, defendDice: number): RoundOdds {
  const key = `${attackDice}:${defendDice}`;
  const hit = roundCache.get(key);
  if (hit) return hit;
  const attacks = enumerateRolls(attackDice);
  const defences = enumerateRolls(defendDice);
  const pairs = Math.min(attackDice, defendDice);
  const counts = new Array<number>(pairs + 1).fill(0);
  for (const a of attacks) {
    for (const d of defences) {
      let lost = 0;
      for (let i = 0; i < pairs; i++) if (a[i]! <= d[i]!) lost += 1;
      counts[lost]! += 1;
    }
  }
  const total = attacks.length * defences.length;
  const odds = counts.map((n, lost) => ({
    attackerLoss: lost,
    defenderLoss: pairs - lost,
    p: n / total,
  }));
  roundCache.set(key, odds);
  return odds;
}

/** Beyond this many armies the ratio decides it; keeps the table small. */
const MAX_STACK = 60;

const captureCache = new Map<number, number>();

/** Probability from 0 to 1 that `attackers` armies take a region held by `defenders`. */
export function captureOdds(attackers: number, defenders: number): number {
  if (defenders <= 0) return 1;
  if (attackers < 2) return 0;
  const biggest = Math.max(attackers, defenders);
  if (biggest > MAX_STACK) {
    const scale = MAX_STACK / biggest;
    return captureOdds(
      Math.max(2, Math.round(attackers * scale)),
      Math.max(1, Math.round(defenders * scale))
    );
  }
  const key = attackers * 1000 + defenders;
  const hit = captureCache.get(key);
  if (hit !== undefined) return hit;
  let p = 0;
  for (const o of roundOdds(Math.min(3, attackers - 1), Math.min(2, defenders))) {
    p += o.p * captureOdds(attackers - o.attackerLoss, defenders - o.defenderLoss);
  }
  captureCache.set(key, p);
  return p;
}

/** "89%", never claiming certainty in either direction while dice are involved. */
export function formatCaptureOdds(attackers: number, defenders: number): string {
  if (defenders <= 0) return "Free";
  const pct = Math.round(captureOdds(attackers, defenders) * 100);
  if (pct >= 100) return "99%";
  if (pct <= 0) return "1%";
  return `${pct}%`;
}

"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { COMBAT_DICE_ROLL_MS, COMBAT_DICE_STAGGER_SINGLE_S, combatDiceRevealMs } from "@/lib/combat-dice-timing";
import type { SeatColor } from "@/lib/player-colors";
import type { LastCombat } from "@/types/game-room";

const PIPS: Record<number, readonly [number, number][]> = {
  1: [[50, 50]],
  2: [[27, 27], [73, 73]],
  3: [[27, 27], [50, 50], [73, 73]],
  4: [[27, 27], [73, 27], [27, 73], [73, 73]],
  5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]],
  6: [[27, 25], [27, 50], [27, 75], [73, 25], [73, 50], [73, 75]],
};

/** Where each face sits on the cube, and the turn that brings it to the front. */
const FACES: { value: number; place: string; show: [x: number, y: number] }[] = [
  { value: 1, place: "", show: [0, 0] },
  { value: 6, place: "rotateY(180deg)", show: [0, 180] },
  { value: 3, place: "rotateY(90deg)", show: [0, -90] },
  { value: 4, place: "rotateY(-90deg)", show: [0, 90] },
  { value: 2, place: "rotateX(90deg)", show: [-90, 0] },
  { value: 5, place: "rotateX(-90deg)", show: [90, 0] },
];

export type DieFate = "win" | "lose" | null;

/** A solid wooden die that tumbles in and lands on `value`. */
export function Die({
  value,
  color,
  size,
  roll,
  seconds,
  index,
  fate,
}: {
  value: number;
  color: SeatColor;
  size: number;
  /** False shows the result straight away. */
  roll: boolean;
  seconds: number;
  /** Varies the throw so no two dice tumble alike. */
  index: number;
  fate: DieFate;
}) {
  const [x, y] = FACES.find((f) => f.value === value)!.show;
  const dir = index % 2 === 0 ? 1 : -1;
  return (
    <motion.div
      style={{ width: size, height: size, perspective: size * 9 }}
      initial={false}
      animate={{
        y: fate === "win" ? -5 : fate === "lose" ? 4 : 0,
        opacity: fate === "lose" ? 0.45 : 1,
        scale: fate === "win" ? 1.06 : fate === "lose" ? 0.9 : 1,
      }}
      transition={{ type: "spring", stiffness: 420, damping: 20 }}
      className="relative shrink-0"
      aria-hidden
    >
      <motion.div
        className="absolute inset-x-[8%] -bottom-[12%] h-[26%] rounded-[50%] bg-black/35"
        initial={roll ? { scale: 0.4, opacity: 0.1 } : false}
        animate={{ scale: [0.4, 1, 0.7, 1], opacity: [0.1, 1, 0.5, 1] }}
        transition={{ duration: roll ? seconds : 0, times: [0, 0.55, 0.75, 1] }}
      />
      <motion.div
        className="absolute inset-0"
        initial={roll ? { y: -size * 1.5, x: dir * size * 0.9 } : false}
        animate={{ y: [-size * 1.5, 0, -size * 0.38, 0], x: 0 }}
        transition={{ duration: roll ? seconds : 0, times: [0, 0.55, 0.75, 1], ease: "easeInOut", x: { duration: roll ? seconds : 0, ease: "easeOut" } }}
        style={{ transformStyle: "preserve-3d" }}
      >
        {/* A slight tilt keeps two side faces in view, so it reads as a solid block. */}
        <div className="absolute inset-0" style={{ transformStyle: "preserve-3d", transform: `rotateX(-16deg) rotateY(${dir * 14}deg)` }}>
          <motion.div
            className="absolute inset-0"
            style={{ transformStyle: "preserve-3d" }}
            initial={roll ? { rotateX: x - 720 - index * 90, rotateY: y + dir * 540 } : false}
            animate={{ rotateX: x, rotateY: y }}
            transition={{ duration: roll ? seconds : 0, ease: [0.2, 0.7, 0.3, 1] }}
          >
            {FACES.map((f) => (
              <svg
                key={f.value}
                viewBox="0 0 100 100"
                className="absolute inset-0 h-full w-full"
                style={{ transform: `${f.place} translateZ(${size / 2 - 0.5}px)`, backfaceVisibility: "hidden" }}
              >
                <rect width="100" height="100" rx="14" fill={color.edge} />
                <rect x="3" y="3" width="94" height="94" rx="15" fill={color.face} />
                {PIPS[f.value]!.map(([cx, cy], i) => (
                  <circle key={i} cx={cx} cy={cy} r={10} fill={color.ink} />
                ))}
              </svg>
            ))}
          </motion.div>
        </div>
      </motion.div>
    </motion.div>
  );
}

const highFirst = (rolls: number[]) => [...rolls].sort((a, b) => b - a);

/**
 * Both sides' dice for the latest battle. They tumble, land one after another,
 * then the losing die of each pair drops back. Give it a new `key` per battle.
 */
export function BattleDice({
  combat,
  attacker,
  defender,
  roll,
  size = 44,
}: {
  combat: LastCombat;
  attacker: SeatColor;
  defender: SeatColor;
  roll: boolean;
  size?: number;
}) {
  const reduced = useReducedMotion() === true;
  const rolling = roll && !reduced;
  const [landed, setLanded] = useState(!rolling);
  const revealMs = combatDiceRevealMs(combat, reduced);

  useEffect(() => {
    if (landed) return;
    const t = window.setTimeout(() => setLanded(true), revealMs);
    return () => window.clearTimeout(t);
  }, [landed, revealMs]);

  const a = highFirst(combat.attackerRolls);
  const d = highFirst(combat.defenderRolls);
  const base = (combat.fromTurbo ? COMBAT_DICE_ROLL_MS.turbo : COMBAT_DICE_ROLL_MS.normal) / 1000;
  const time = (i: number) => base + (combat.fromTurbo ? 0 : i * COMBAT_DICE_STAGGER_SINGLE_S);
  const fate = (mine: number | undefined, theirs: number | undefined, tieWins: boolean): DieFate => {
    if (!landed || mine === undefined || theirs === undefined) return null;
    return mine > theirs || (tieWins && mine === theirs) ? "win" : "lose";
  };

  return (
    <div className="flex shrink-0 items-center gap-5 py-1">
      <div className="flex gap-4">
        {a.map((v, i) => (
          <Die key={i} index={i} value={v} color={attacker} size={size} roll={rolling} seconds={time(i)} fate={fate(v, d[i], false)} />
        ))}
      </div>
      <div className="flex gap-4">
        {d.map((v, i) => (
          <Die key={i} index={a.length + i} value={v} color={defender} size={size} roll={rolling} seconds={time(a.length + i)} fate={fate(v, a[i], true)} />
        ))}
      </div>
      <p className="sr-only" role="status">
        {landed ? `Attacker rolled ${a.join(", ")}. Defender rolled ${d.join(", ")}.` : "Rolling the dice"}
      </p>
    </div>
  );
}

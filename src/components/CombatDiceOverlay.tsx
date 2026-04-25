"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  COMBAT_DICE_ROLL_MS,
  COMBAT_DICE_STAGGER_SINGLE_S,
} from "@/lib/combat-dice-timing";
import type { LastCombat } from "@/types/game-room";

type Props = {
  combat: LastCombat | null;
  onDismiss?: () => void;
};

const ROLL_MS = COMBAT_DICE_ROLL_MS;
const TICK_MS = 72;
const WOBBLE_DURATION_S = 0.7;
const STAGGER_SINGLE = COMBAT_DICE_STAGGER_SINGLE_S;

/** Pip center positions in 0–100 viewBox space (standard d6 layout). */
const PIP_LAYOUTS: Record<number, readonly [number, number][]> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 28],
    [28, 50],
    [28, 72],
    [72, 28],
    [72, 50],
    [72, 72],
  ],
};

function fakeDigit(tick: number, salt: number): number {
  return ((tick * 5 + salt * 17) % 6) + 1;
}

type DieSide = "attacker" | "defender";

function dieShellClasses(side: DieSide): string {
  if (side === "attacker") {
    return "border-[#00ff00]/45 bg-gradient-to-br from-slate-100 to-slate-200/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_2px_8px_rgba(0,255,0,0.12)]";
  }
  return "border-[#ff4444]/45 bg-gradient-to-br from-slate-100 to-slate-200/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_2px_8px_rgba(239,68,68,0.12)]";
}

function pipClassForSide(side: DieSide): string {
  return side === "attacker" ? "fill-[#15803d]" : "fill-[#b91c1c]";
}

function DieFaceSvg({
  value,
  pipClassName,
}: {
  value: number;
  pipClassName: string;
}) {
  const v = value >= 1 && value <= 6 ? value : 1;
  const pips = PIP_LAYOUTS[v] ?? PIP_LAYOUTS[1]!;

  return (
    <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
      <rect
        x="3"
        y="3"
        width="94"
        height="94"
        rx="14"
        className="fill-[#f8fafc] stroke-slate-300/80"
        strokeWidth={2}
      />
      {pips.map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r={9.5} className={pipClassName} />
      ))}
    </svg>
  );
}

function AnimatedDie({
  finalValue,
  side,
  tick,
  revealed,
  fromTurbo,
  staggerIndex,
}: {
  finalValue: number;
  side: DieSide;
  tick: number;
  revealed: boolean;
  fromTurbo: boolean;
  staggerIndex: number;
}) {
  const salt = staggerIndex * 13 + (side === "defender" ? 101 : 0);
  const display = revealed ? finalValue : fakeDigit(tick, salt);
  const stagger = revealed && !fromTurbo ? staggerIndex * STAGGER_SINGLE : 0;
  const pipClass = pipClassForSide(side);

  return (
    <motion.div
      className={`relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border p-1 md:h-11 md:w-11 ${dieShellClasses(side)}`}
      initial={false}
      animate={
        revealed
          ? { scale: 1, opacity: 1, rotate: 0, y: 0 }
          : {
              scale: [1, 1.06, 1],
              rotate: [0, -14, 12, -8, 0],
              y: [0, -3, 0],
            }
      }
      transition={
        revealed
          ? { type: "spring", stiffness: 380, damping: 26, delay: stagger }
          : { duration: WOBBLE_DURATION_S, repeat: Infinity, ease: "easeInOut" }
      }
    >
      <DieFaceSvg value={display} pipClassName={pipClass} />
      <span className="sr-only">{revealed ? `Die: ${finalValue}` : "Rolling"}</span>
    </motion.div>
  );
}

function CombatDicePanel({
  combat,
  onDismiss,
}: {
  combat: LastCombat;
  onDismiss: () => void;
}) {
  const prefersReduced = useReducedMotion();
  const fromTurbo = Boolean(combat.fromTurbo);
  const [tick, setTick] = useState(0);
  /** Async-only: set true when roll timer completes (see effect). */
  const [timerDone, setTimerDone] = useState(false);

  const revealed = prefersReduced === true || timerDone;

  useEffect(() => {
    if (prefersReduced === true) return;

    const ms = fromTurbo ? ROLL_MS.turbo : ROLL_MS.normal;
    const interval = window.setInterval(() => setTick((t) => t + 1), TICK_MS);
    const doneTimer = window.setTimeout(() => {
      window.clearInterval(interval);
      setTimerDone(true);
    }, ms);
    return () => {
      window.clearInterval(interval);
      window.clearTimeout(doneTimer);
    };
  }, [fromTurbo, prefersReduced, combat.fromTerritoryId, combat.toTerritoryId, combat.result]);

  return (
    <motion.div
      initial={{ scale: 0.92, y: 12 }}
      animate={{ scale: 1, y: 0 }}
      exit={{ scale: 0.95, opacity: 0 }}
      transition={{ type: "spring", stiffness: 420, damping: 28 }}
      className="max-w-md rounded-2xl border border-red-500/40 bg-slate-950/95 p-6 shadow-[0_0_40px_-8px_rgba(239,68,68,0.45)]"
      onClick={(e) => e.stopPropagation()}
    >
      <p className="font-mono text-xs uppercase tracking-[0.3em] text-red-400 md:text-[10px]">Combat channel</p>
      <h3 className="mt-2 text-xl font-semibold text-red-100 md:text-lg">Exchange</h3>
      <p className="mt-1 font-mono text-sm text-slate-500 md:text-xs">
        {combat.fromTerritoryId} → {combat.toTerritoryId}
      </p>
      <div className="mt-4 flex flex-wrap gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-[#00ff00]/80 md:text-[10px]">Attacker</p>
          <div className="mt-2 flex gap-2">
            {combat.attackerRolls.map((d, i) => (
              <AnimatedDie
                key={`a-${i}`}
                finalValue={d}
                side="attacker"
                tick={tick}
                revealed={revealed}
                fromTurbo={fromTurbo}
                staggerIndex={i}
              />
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-[#ff0000]/80 md:text-[10px]">Defender</p>
          <div className="mt-2 flex gap-2">
            {combat.defenderRolls.map((d, i) => (
              <AnimatedDie
                key={`d-${i}`}
                finalValue={d}
                side="defender"
                tick={tick}
                revealed={revealed}
                fromTurbo={fromTurbo}
                staggerIndex={combat.attackerRolls.length + i}
              />
            ))}
          </div>
        </div>
      </div>
      <motion.p
        className="mt-4 text-base text-slate-300 md:text-sm"
        initial={false}
        animate={revealed ? { opacity: 1, y: 0 } : { opacity: 0.35, y: 4 }}
        transition={{ duration: 0.4 }}
      >
        {combat.result}
      </motion.p>
      <button
        type="button"
        onClick={onDismiss}
        className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-lg border border-white/15 bg-white/5 px-5 text-base font-medium text-slate-200 hover:bg-white/10 md:min-h-11 md:text-sm"
      >
        Acknowledge
      </button>
    </motion.div>
  );
}

export function CombatDiceOverlay({ combat, onDismiss }: Props) {
  const [open, setOpen] = useState(true);
  if (!combat || !open) return null;

  const dismiss = () => {
    setOpen(false);
    onDismiss?.();
  };

  const isNeutralClaim = combat.attackerRolls.length === 0 && combat.defenderRolls.length === 0;

  if (isNeutralClaim) return null;

  return (
    <AnimatePresence>
      {combat && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Combat result"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={dismiss}
        >
          <CombatDicePanel combat={combat} onDismiss={dismiss} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

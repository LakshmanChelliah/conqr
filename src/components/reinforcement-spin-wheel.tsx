"use client";

import { animate, motion, useMotionValue } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { TableDialog } from "@/components/table-dialog";
import { playFeelSound, pulseHaptic, readFeelPrefs } from "@/lib/audio-haptics";
import { SEAT_COLORS } from "@/lib/player-colors";

/** Degrees per wedge; matches server odds (75%, 15%, 7%, 2%, 1%). */
const SWEEP_DEG = [270, 54, 25.2, 7.2, 3.6] as const;
const TROOP_LABELS = [1, 2, 3, 4, 5] as const;

function midAngleDegreesForTroops(troops: number): number {
  let start = 0;
  for (let i = 0; i < SWEEP_DEG.length; i++) {
    const sw = SWEEP_DEG[i]!;
    if (TROOP_LABELS[i] === troops) {
      return start + sw / 2;
    }
    start += sw;
  }
  return 135;
}

function targetRotationDegrees(troops: number, fullSpins: number): number {
  const mid = midAngleDegreesForTroops(troops);
  const align = (360 - (mid % 360)) % 360;
  return 360 * fullSpins + align;
}

/** One painted colour per prize, +1 through +5. */
const WEDGE_COLORS = [3, 1, 2, 0, 4].map((i) => SEAT_COLORS[i]!);

const WHEEL_BACKGROUND = (() => {
  let at = 0;
  const stops = SWEEP_DEG.map((sweep, i) => {
    const from = at;
    at += sweep;
    return `${WEDGE_COLORS[i]!.face} ${from}deg ${at}deg`;
  });
  return `conic-gradient(from 0deg, ${stops.join(", ")})`;
})();

function celebrate() {
  const prefs = readFeelPrefs();
  if (prefs.soundOn) playFeelSound("continent");
  if (prefs.hapticsOn) pulseHaptic(40);
}

type Props = {
  subPhase: "spin" | "reinforce";
  lastSpinBonus?: number;
  revision: number;
  isMyTurn: boolean;
  onResolveSpin: () => void;
};

export function ReinforcementSpinWheel({
  subPhase,
  lastSpinBonus,
  revision,
  isMyTurn,
  onResolveSpin,
}: Props) {
  const rotation = useMotionValue(0);
  const landingAnimRef = useRef<ReturnType<typeof animate> | null>(null);
  const waitIntervalRef = useRef<number | null>(null);

  const [phase, setPhase] = useState<"idle" | "waiting" | "landing" | "done">("idle");
  const [dismissed, setDismissed] = useState(false);
  const lastResultKey = useRef<string | null>(null);

  const reduced =
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  useEffect(() => {
    if (subPhase === "spin") {
      lastResultKey.current = null;
      rotation.set(0);
      /* eslint-disable-next-line react-hooks/set-state-in-effect -- reset on phase transition */
      setPhase("idle");
      setDismissed(false);
      landingAnimRef.current?.stop();
      if (waitIntervalRef.current !== null) {
        window.clearInterval(waitIntervalRef.current);
        waitIntervalRef.current = null;
      }
    }
  }, [subPhase, rotation]);

  const stopWaitingSpin = useCallback(() => {
    if (waitIntervalRef.current !== null) {
      window.clearInterval(waitIntervalRef.current);
      waitIntervalRef.current = null;
    }
  }, []);

  const runLanding = useCallback(
    (bonus: number, key: string) => {
      if (lastResultKey.current === key) return;
      lastResultKey.current = key;

      stopWaitingSpin();
      landingAnimRef.current?.stop();

      const current = rotation.get();
      const target = current + targetRotationDegrees(bonus, 6);
      setPhase("landing");

      if (reduced) {
        rotation.set(target);
        setPhase("done");
        celebrate();
        return;
      }

      landingAnimRef.current = animate(rotation, target, {
        duration: 2.75,
        ease: [0.12, 0.72, 0.12, 1],
        onComplete: () => {
          setPhase("done");
          celebrate();
        },
      });
    },
    [rotation, reduced, stopWaitingSpin]
  );

  useEffect(() => {
    if (dismissed) return;
    if (subPhase !== "reinforce" || lastSpinBonus === undefined || !isMyTurn) return;
    const key = `${revision}-${lastSpinBonus}`;
    if (phase === "waiting" || phase === "idle") {
      /* eslint-disable-next-line react-hooks/set-state-in-effect -- snapshot drives landing animation */
      runLanding(lastSpinBonus, key);
    }
  }, [subPhase, lastSpinBonus, revision, isMyTurn, phase, runLanding, dismissed]);

  const handleSpinClick = () => {
    if (phase !== "idle") return;
    setPhase("waiting");
    onResolveSpin();

    if (reduced) return;

    stopWaitingSpin();
    waitIntervalRef.current = window.setInterval(() => {
      rotation.set(rotation.get() + 22);
    }, 28);
  };

  const handleContinue = () => {
    landingAnimRef.current?.stop();
    stopWaitingSpin();
    setDismissed(true);
    setPhase("idle");
  };

  useEffect(() => {
    return () => {
      stopWaitingSpin();
      landingAnimRef.current?.stop();
    };
  }, [stopWaitingSpin]);

  const open =
    isMyTurn && !dismissed && (subPhase === "spin" || (subPhase === "reinforce" && lastSpinBonus !== undefined));
  const done = subPhase === "reinforce" && phase === "done" && lastSpinBonus !== undefined;

  return (
    <TableDialog
      open={open}
      title={done ? `${lastSpinBonus} extra ${lastSpinBonus === 1 ? "army" : "armies"}` : "Spin for extra armies"}
    >
      <p className="leading-snug text-ink-faint">
        {done ? "Added to the armies you place this turn." : "You took enough regions last turn to earn a spin."}
      </p>
      <div className="relative mx-auto mt-6 h-64 w-64">
        <motion.div
          className="absolute left-1/2 -top-3 z-10 -ml-4 h-8 w-8 origin-top"
          animate={phase === "waiting" || phase === "landing" ? { rotate: [-9, 9] } : { rotate: 0 }}
          transition={
            phase === "waiting" || phase === "landing"
              ? { duration: 0.09, repeat: Infinity, repeatType: "mirror" }
              : { duration: 0.2 }
          }
          aria-hidden
        >
          <svg viewBox="0 0 32 32" className="h-8 w-8">
            <path d="M3 4h26L16 30z" fill="#fff8e8" stroke="#33210c" strokeWidth={2.5} strokeLinejoin="round" />
          </svg>
        </motion.div>
        <div className="absolute inset-0 translate-y-2 rounded-full bg-[#33210c]" aria-hidden />
        <motion.div
          className="absolute inset-0 rounded-full border-[7px] border-[#33210c]"
          style={{ background: WHEEL_BACKGROUND, rotate: rotation }}
          aria-hidden
        />
        <div className="parchment-surface absolute inset-[33%] flex items-center justify-center rounded-full" aria-live="polite">
          <motion.span
            key={done ? "won" : "idle"}
            initial={done && !reduced ? { scale: 0.3 } : false}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 420, damping: 12 }}
            className="font-display text-4xl text-ink-strong"
          >
            {done ? `+${lastSpinBonus}` : "?"}
          </motion.span>
        </div>
      </div>
      <ul className="mt-6 flex justify-center gap-2" aria-label="Chance of each prize">
        {TROOP_LABELS.map((n, i) => (
          <li key={n} className="flex w-12 flex-col items-center rounded-xl bg-card-muted pb-1.5 pt-1">
            <span
              className="font-display mt-0.5 rounded-lg px-2 text-lg leading-snug"
              style={{ backgroundColor: WEDGE_COLORS[i]!.face, color: WEDGE_COLORS[i]!.ink }}
            >
              +{n}
            </span>
            <span className="mt-1 text-xs font-bold tabular-nums text-ink-faint">{Math.round(SWEEP_DEG[i]! / 3.6)}%</span>
          </li>
        ))}
      </ul>
      {done ? (
        <button type="button" className="btn btn-primary mt-6 w-full" onClick={handleContinue}>
          Place armies
        </button>
      ) : (
        <button type="button" disabled={phase !== "idle"} onClick={handleSpinClick} className="btn btn-primary mt-6 w-full">
          {phase === "idle" ? "Spin" : "Spinning"}
        </button>
      )}
    </TableDialog>
  );
}

"use client";

import { animate, motion, useMotionValue } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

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

/** Parchment-aware wedge tints — wax inks rather than neon. */
const CONIC_STOPS = [
  "rgba(168, 114, 26, 0.85) 0deg 270deg",
  "rgba(92, 43, 102, 0.85) 270deg 324deg",
  "rgba(27, 95, 58, 0.85) 324deg 349.2deg",
  "rgba(178, 32, 32, 0.85) 349.2deg 356.4deg",
  "rgba(31, 58, 138, 0.85) 356.4deg 360deg",
].join(", ");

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

  const [mounted, setMounted] = useState(false);
  const [phase, setPhase] = useState<"idle" | "waiting" | "landing" | "done">("idle");
  const [dismissed, setDismissed] = useState(false);
  const lastResultKey = useRef<string | null>(null);

  const reduced =
    typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

  useEffect(() => {
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- portal gate mount flag */
    setMounted(true);
  }, []);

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
        return;
      }

      landingAnimRef.current = animate(rotation, target, {
        duration: 2.75,
        ease: [0.12, 0.72, 0.12, 1],
        onComplete: () => setPhase("done"),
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

  if (!mounted) return null;

  if (subPhase === "spin" && !isMyTurn) {
    return (
      <div className="parchment-inset-card rounded-xl border-[color:var(--wax-gold)]/40 px-3 py-3 text-base text-[color:var(--ink-strong)] md:text-sm">
        Bonus reinforcement wheel: active player is spinning.
      </div>
    );
  }

  const showModal =
    isMyTurn &&
    !dismissed &&
    (subPhase === "spin" || (subPhase === "reinforce" && lastSpinBonus !== undefined));

  const modal =
    showModal &&
    createPortal(
      <div
        className="fixed inset-0 z-[80] flex items-center justify-center bg-[color:var(--ink-strong)]/55 p-4 backdrop-blur-md"
        role="dialog"
        aria-modal="true"
        aria-labelledby="spin-wheel-title"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
          className="parchment-surface-strong relative flex w-full max-w-md flex-col items-center gap-5 rounded-2xl px-6 py-8 max-md:max-h-[min(92vh,680px)] max-md:overflow-y-auto"
        >
          <div className="text-center">
            <p
              id="spin-wheel-title"
              className="font-mono text-xs uppercase tracking-[0.28em] text-[color:var(--wax-gold)] md:text-[10px]"
            >
              Territory bonus
            </p>
            <p className="mt-2 text-base text-[color:var(--ink-strong)] md:text-sm">
              {subPhase === "spin" ? (
                <>
                  You captured territory last turn.
                  <span className="block text-[color:var(--ink-faint)]">Spin the wheel for extra reinforcements.</span>
                </>
              ) : phase === "done" ? (
                <>
                  Result:{" "}
                  <span className="font-mono text-[color:var(--wax-emerald)]">
                    +{lastSpinBonus} troop{lastSpinBonus === 1 ? "" : "s"}
                  </span>
                </>
              ) : (
                <span className="text-[color:var(--ink-faint)]">Landing…</span>
              )}
            </p>
          </div>

          <div className="relative mx-auto h-[min(16rem,70vw)] w-[min(16rem,70vw)] shrink-0 md:h-56 md:w-56">
            <div className="pointer-events-none absolute left-1/2 top-0 z-10 -translate-x-1/2" aria-hidden>
              <div className="h-0 w-0 border-x-[14px] border-x-transparent border-t-[22px] border-t-[color:var(--wax-red)] drop-shadow-[0_4px_10px_rgba(70,40,12,0.45)] md:border-x-[12px] md:border-t-[18px]" />
            </div>
            <motion.div
              className="h-full w-full rounded-full shadow-[0_0_28px_rgba(70,40,12,0.32)]"
              style={{
                background: `conic-gradient(from 0deg, ${CONIC_STOPS})`,
                rotate: rotation,
              }}
            />
            <div
              className="parchment-surface-strong pointer-events-none absolute inset-[11%] flex flex-col items-center justify-center gap-1 rounded-full px-3 py-4 text-center"
              aria-hidden
            >
              <span className="display-serif text-[clamp(1.125rem,4.5vw,1.5rem)] font-bold uppercase leading-none tracking-[0.32em] text-[color:var(--wax-red)] drop-shadow-[0_1px_0_rgba(255,246,220,0.7)]">
                Bonus
              </span>
              <span className="max-w-[7rem] font-mono text-[10px] font-medium uppercase leading-tight tracking-[0.22em] text-[color:var(--ink-faint)] md:max-w-[6.5rem] md:text-[9px]">
                Reinforce pool
              </span>
            </div>
          </div>

          <p className="text-center font-mono text-[11px] tabular-nums leading-relaxed tracking-wide text-[color:var(--ink-faint)] md:text-[10px]">
            <span className="text-[color:var(--ink-mist)]">Odds · </span>
            <span className="text-[color:var(--wax-gold)]">75%</span>
            <span className="text-[color:var(--ink-mist)]"> → +1 · </span>
            <span className="text-[#5c2b66]">15%</span>
            <span className="text-[color:var(--ink-mist)]"> → +2 · </span>
            <span className="text-[color:var(--wax-emerald)]">7%</span>
            <span className="text-[color:var(--ink-mist)]"> → +3 · </span>
            <span className="text-[color:var(--wax-red)]">2%</span>
            <span className="text-[color:var(--ink-mist)]"> → +4 · </span>
            <span className="text-[#1f3a8a]">1%</span>
            <span className="text-[color:var(--ink-mist)]"> → +5</span>
          </p>

          {subPhase === "spin" && (
            <button
              type="button"
              disabled={phase !== "idle"}
              onClick={handleSpinClick}
              className="inline-flex min-h-12 min-w-[220px] items-center justify-center rounded-xl border-2 border-[color:var(--wax-red)] bg-[color:var(--wax-red)] px-8 text-base font-semibold text-[color:var(--parchment-bg)] shadow-[0_4px_18px_-8px_rgba(155,28,28,0.55)] transition enabled:hover:bg-[color:var(--wax-red-bright)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] disabled:cursor-wait disabled:opacity-70 md:min-h-11 md:text-sm"
            >
              {phase === "idle" ? "Spin" : "Spinning…"}
            </button>
          )}

          {subPhase === "reinforce" && phase === "done" && lastSpinBonus !== undefined && (
            <>
              <p className="text-center text-sm text-[color:var(--ink-faint)] md:text-xs">
                Bonus added to your pool. Deploy from the reinforcement grant below.
              </p>
              <button
                type="button"
                className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[color:var(--wax-emerald)]/55 bg-[color:var(--wax-emerald)]/15 px-8 text-base font-semibold text-[color:var(--wax-emerald)] transition hover:bg-[color:var(--wax-emerald)]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-emerald)] md:min-h-11 md:text-sm"
                onClick={handleContinue}
              >
                Continue
              </button>
            </>
          )}
        </motion.div>
      </div>,
      document.body
    );

  return (
    <>
      {modal}
    </>
  );
}

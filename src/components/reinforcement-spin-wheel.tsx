"use client";

import { animate, motion, useMotionValue } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/** Degrees per wedge — matches server odds: 75%, 15%, 7%, 2%, 1%. */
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

const CONIC_STOPS = [
  "rgba(34,211,238,0.92) 0deg 270deg",
  "rgba(167,139,250,0.92) 270deg 324deg",
  "rgba(52,211,153,0.92) 324deg 349.2deg",
  "rgba(251,191,36,0.92) 349.2deg 356.4deg",
  "rgba(244,114,182,0.92) 356.4deg 360deg",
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
    setMounted(true);
  }, []);

  useEffect(() => {
    if (subPhase === "spin") {
      lastResultKey.current = null;
      rotation.set(0);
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
      <div className="rounded-xl border border-fuchsia-500/30 bg-fuchsia-950/30 px-3 py-3 text-base text-fuchsia-100/90 md:text-sm">
        Bonus reinforcement wheel — active player is spinning.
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
        className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        role="dialog"
        aria-modal="true"
        aria-labelledby="spin-wheel-title"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.94, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
          className="relative flex w-full max-w-md flex-col items-center gap-5 rounded-2xl border border-cyan-500/40 bg-slate-950/95 px-6 py-8 shadow-[0_0_60px_rgba(34,211,238,0.12)] max-md:max-h-[min(92vh,680px)] max-md:overflow-y-auto"
        >
          <div className="text-center">
            <p
              id="spin-wheel-title"
              className="font-mono text-xs uppercase tracking-[0.28em] text-cyan-200/90 md:text-[10px]"
            >
              Territory bonus
            </p>
            <p className="mt-2 text-base text-slate-300 md:text-sm">
              {subPhase === "spin" ? (
                <>
                  You captured territory last turn.
                  <span className="block text-slate-400">Spin the wheel for extra reinforcements.</span>
                </>
              ) : phase === "done" ? (
                <>
                  Result:{" "}
                  <span className="font-mono text-emerald-300">
                    +{lastSpinBonus} troop{lastSpinBonus === 1 ? "" : "s"}
                  </span>
                </>
              ) : (
                <span className="text-slate-400">Landing…</span>
              )}
            </p>
          </div>

          <div className="relative mx-auto h-[min(16rem,70vw)] w-[min(16rem,70vw)] shrink-0 md:h-56 md:w-56">
            <div className="pointer-events-none absolute left-1/2 top-0 z-10 -translate-x-1/2" aria-hidden>
              <div className="h-0 w-0 border-x-[14px] border-x-transparent border-t-[22px] border-t-cyan-300 drop-shadow-[0_4px_12px_rgba(0,0,0,0.5)] md:border-x-[12px] md:border-t-[18px]" />
            </div>
            <motion.div
              className="h-full w-full rounded-full shadow-[0_0_48px_rgba(34,211,238,0.2)]"
              style={{
                background: `conic-gradient(from 0deg, ${CONIC_STOPS})`,
                rotate: rotation,
              }}
            />
            <div
              className="pointer-events-none absolute inset-[11%] flex flex-col items-center justify-center gap-1 rounded-full border border-cyan-400/25 bg-gradient-to-b from-slate-950/98 via-slate-900/95 to-slate-950/98 px-3 py-4 text-center shadow-[inset_0_2px_24px_rgba(0,0,0,0.65),0_0_0_1px_rgba(34,211,238,0.08)]"
              aria-hidden
            >
              <span className="font-sans text-[clamp(1.125rem,4.5vw,1.5rem)] font-bold uppercase leading-none tracking-[0.32em] text-cyan-100 drop-shadow-[0_0_20px_rgba(34,211,238,0.45)]">
                Bonus
              </span>
              <span className="max-w-[7rem] font-mono text-[10px] font-medium uppercase leading-tight tracking-[0.22em] text-slate-500 md:max-w-[6.5rem] md:text-[9px]">
                Reinforce pool
              </span>
            </div>
          </div>

          <p className="text-center font-mono text-[11px] tabular-nums leading-relaxed tracking-wide text-slate-400 md:text-[10px]">
            <span className="text-slate-500">Odds · </span>
            <span className="text-cyan-200/85">75%</span>
            <span className="text-slate-600"> → +1 · </span>
            <span className="text-violet-200/85">15%</span>
            <span className="text-slate-600"> → +2 · </span>
            <span className="text-emerald-200/85">7%</span>
            <span className="text-slate-600"> → +3 · </span>
            <span className="text-amber-200/85">2%</span>
            <span className="text-slate-600"> → +4 · </span>
            <span className="text-pink-200/85">1%</span>
            <span className="text-slate-600"> → +5</span>
          </p>

          {subPhase === "spin" && (
            <button
              type="button"
              disabled={phase !== "idle"}
              onClick={handleSpinClick}
              className="inline-flex min-h-12 min-w-[220px] items-center justify-center rounded-xl border border-cyan-500/50 bg-cyan-500/25 px-8 text-base font-semibold text-cyan-50 shadow-[0_0_28px_rgba(34,211,238,0.35)] transition enabled:hover:bg-cyan-500/35 disabled:cursor-wait disabled:opacity-70 md:min-h-11 md:text-sm"
            >
              {phase === "idle" ? "Spin" : "Spinning…"}
            </button>
          )}

          {subPhase === "reinforce" && phase === "done" && lastSpinBonus !== undefined && (
            <>
              <p className="text-center text-sm text-slate-400 md:text-xs">
                Bonus added to your pool. Deploy from the reinforcement grant below.
              </p>
              <button
                type="button"
                className="inline-flex min-h-12 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-8 text-base font-semibold text-emerald-100 md:min-h-11 md:text-sm"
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

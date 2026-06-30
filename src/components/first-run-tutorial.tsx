"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Crosshair,
  Flag,
  HandCoins,
  Map as MapIcon,
  ScrollText,
  Sparkles,
  X,
} from "lucide-react";

type Step = {
  id: string;
  kicker: string;
  title: string;
  body: string;
  Icon: typeof Crosshair;
};

const STEPS: Step[] = [
  {
    id: "setup-claim",
    kicker: "Setup · Claim",
    title: "Plant your flag",
    body: "Tap an unclaimed region to capture it with one army. Turn passes after each placement until everyone has spent their starting pool.",
    Icon: MapIcon,
  },
  {
    id: "setup-deploy",
    kicker: "Setup · Deploy",
    title: "Reinforce your front",
    body: "Once the map fills, you spend reserves on regions you already hold. Stack borders you want to defend or push from.",
    Icon: ScrollText,
  },
  {
    id: "reinforce",
    kicker: "Turn · Reinforce",
    title: "Bring in armies",
    body: "Each turn you receive territories ÷ 3 (min 2) plus full-continent bonuses. Tap your regions to place — one tap = +1.",
    Icon: HandCoins,
  },
  {
    id: "attack",
    kicker: "Turn · Attack",
    title: "Press the offensive",
    body: "Tap an attacker, then an adjacent enemy or unclaimed region. Turbo keeps rolling until you stop or you must commit captured troops.",
    Icon: Crosshair,
  },
  {
    id: "fortify",
    kicker: "Turn · Fortify",
    title: "Re-route troops",
    body: "End attacks, then move armies between any two of your connected regions before passing the turn. Use it to seed your next push.",
    Icon: Sparkles,
  },
  {
    id: "end-turn",
    kicker: "Turn · End",
    title: "Pass the dice",
    body: "End fortify to hand off. Capture territories twice in one turn to earn a bonus spin at the start of your next turn.",
    Icon: Flag,
  },
];

type Props = {
  open: boolean;
  onClose: () => void;
};

/**
 * Modal "spotlight" walkthrough. We use a centered card flow rather than DOM
 * spotlights to stay robust across mobile + fullscreen modes — the steps cover
 * every game phase in order with the same hand-drawn parchment chrome.
 */
export function FirstRunTutorial({ open, onClose }: Props) {
  const [stepIdx, setStepIdx] = useState(0);
  const prefersReducedMotion = useReducedMotion();
  const step = STEPS[stepIdx];
  const isLast = stepIdx === STEPS.length - 1;

  const close = useCallback(() => {
    setStepIdx(0);
    onClose();
  }, [onClose]);

  useEffect(() => {
    if (!open) {
      /* eslint-disable-next-line react-hooks/set-state-in-effect -- reset progress when the overlay re-opens */
      setStepIdx(0);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") setStepIdx((i) => Math.min(STEPS.length - 1, i + 1));
      if (e.key === "ArrowLeft") setStepIdx((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  const portalTarget = useMemo(() => (typeof document === "undefined" ? null : document.body), []);
  if (!portalTarget) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[color:var(--ink-strong)]/65 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tutorial-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.1 : 0.25 }}
        >
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
            transition={{ duration: prefersReducedMotion ? 0.12 : 0.3 }}
            className="parchment-surface-strong relative w-full max-w-lg rounded-3xl p-6 md:p-7"
          >
            <button
              type="button"
              onClick={close}
              aria-label="Close tutorial"
              className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full text-[color:var(--ink-faint)] transition hover:bg-[color:var(--parchment-deep)] hover:text-[color:var(--ink-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)]"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--wax-gold)]/15 text-[color:var(--wax-gold)]">
                <step.Icon className="h-6 w-6" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-mono text-[10px] uppercase tracking-[0.32em] text-[color:var(--wax-red)]">
                  {step.kicker}
                </p>
                <h2 id="tutorial-title" className="display-serif mt-1 text-2xl font-semibold tracking-tight text-[color:var(--ink-strong)] md:text-xl">
                  {step.title}
                </h2>
                <p className="mt-3 text-base leading-relaxed text-[color:var(--ink-faint)] md:text-sm">
                  {step.body}
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-2">
              {STEPS.map((s, i) => (
                <span
                  key={s.id}
                  aria-hidden
                  className={`h-1.5 flex-1 rounded-full transition ${
                    i <= stepIdx ? "bg-[color:var(--wax-red)]/85" : "bg-[color:var(--paper-stroke)]"
                  }`}
                />
              ))}
            </div>

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                disabled={stepIdx === 0}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)] px-4 text-sm font-semibold text-[color:var(--ink-strong)] transition hover:bg-[color:var(--parchment-deep)] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Back
              </button>
              <div className="flex flex-1 items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={close}
                  className="inline-flex min-h-11 items-center justify-center rounded-xl border border-transparent px-3 text-xs font-semibold uppercase tracking-wide text-[color:var(--ink-faint)] hover:text-[color:var(--wax-red)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)]"
                >
                  Skip
                </button>
                {isLast ? (
                  <button
                    type="button"
                    onClick={close}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[color:var(--wax-emerald)]/60 bg-[color:var(--wax-emerald)]/20 px-5 text-sm font-bold text-[color:var(--wax-emerald)] shadow-[0_4px_18px_-6px_rgba(44,107,58,0.5)] transition hover:bg-[color:var(--wax-emerald)]/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)]"
                  >
                    Take the field
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setStepIdx((i) => Math.min(STEPS.length - 1, i + 1))}
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[color:var(--wax-red)] bg-[color:var(--wax-red)] px-5 text-sm font-bold text-[color:var(--parchment-bg)] shadow-[0_4px_18px_-6px_rgba(155,28,28,0.5)] transition hover:bg-[color:var(--wax-red-bright)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)]"
                  >
                    Next
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    portalTarget
  );
}

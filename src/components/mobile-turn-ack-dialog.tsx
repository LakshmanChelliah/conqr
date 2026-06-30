"use client";

import { motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, Crosshair, ShieldAlert, Sparkles } from "lucide-react";
import type { MobileTurnAck } from "@/lib/mobile-battle-guidance";

type Props = {
  ack: MobileTurnAck;
  onDismiss: () => void;
};

const toneClass: Record<MobileTurnAck["tone"], string> = {
  success: "ring-2 ring-[color:var(--wax-emerald)]/55 ring-offset-2 ring-offset-[color:var(--parchment-bg)]",
  warning: "ring-2 ring-[color:var(--wax-gold)]/55 ring-offset-2 ring-offset-[color:var(--parchment-bg)]",
  danger: "ring-2 ring-[color:var(--wax-red)]/55 ring-offset-2 ring-offset-[color:var(--parchment-bg)]",
  neutral: "ring-2 ring-[color:var(--ink-mist)]/45 ring-offset-2 ring-offset-[color:var(--parchment-bg)]",
};

const iconToneClass: Record<MobileTurnAck["tone"], string> = {
  success: "text-[color:var(--wax-emerald)]",
  warning: "text-[color:var(--wax-gold)]",
  danger: "text-[color:var(--wax-red)]",
  neutral: "text-[color:var(--ink-faint)]",
};

function AckIcon({ tone }: { tone: MobileTurnAck["tone"] }) {
  if (tone === "danger") return <Crosshair className="h-6 w-6" aria-hidden />;
  if (tone === "warning") return <Sparkles className="h-6 w-6" aria-hidden />;
  if (tone === "neutral") return <ShieldAlert className="h-6 w-6" aria-hidden />;
  return <CheckCircle2 className="h-6 w-6" aria-hidden />;
}

export function MobileTurnAckDialog({ ack, onDismiss }: Props) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[color:var(--ink-strong)]/55 px-3 py-[max(1rem,env(safe-area-inset-top),env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobile-turn-ack-title"
    >
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 16, scale: 0.97 }}
        animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
        className={[
          "parchment-surface-strong w-full max-w-md rounded-3xl p-4 shadow-2xl",
          toneClass[ack.tone],
        ].join(" ")}
      >
        <div className="flex items-start gap-3">
          <div className="parchment-inset-card flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
            <span className={iconToneClass[ack.tone]}>
              <AckIcon tone={ack.tone} />
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-[color:var(--ink-faint)]">
              Turn update
            </p>
            <h2
              id="mobile-turn-ack-title"
              className="display-serif mt-1 text-xl font-bold tracking-tight text-[color:var(--ink-strong)]"
            >
              {ack.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[color:var(--ink-faint)]">{ack.message}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-2xl border-2 border-[color:var(--wax-red)] bg-[color:var(--wax-red)] px-5 text-base font-bold text-[color:var(--parchment-bg)] shadow-lg transition hover:bg-[color:var(--wax-red-bright)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)]"
        >
          {ack.cta}
        </button>
      </motion.div>
    </div>
  );
}

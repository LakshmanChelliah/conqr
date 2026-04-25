"use client";

import { motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, Crosshair, ShieldAlert, Sparkles } from "lucide-react";
import type { MobileTurnAck } from "@/lib/mobile-battle-guidance";

type Props = {
  ack: MobileTurnAck;
  onDismiss: () => void;
};

const toneClass: Record<MobileTurnAck["tone"], string> = {
  success: "border-emerald-400/45 bg-emerald-500/15 text-emerald-100 shadow-emerald-950/35",
  warning: "border-amber-400/45 bg-amber-500/15 text-amber-100 shadow-amber-950/35",
  danger: "border-rose-400/45 bg-rose-500/15 text-rose-100 shadow-rose-950/35",
  neutral: "border-cyan-400/35 bg-cyan-500/10 text-cyan-100 shadow-cyan-950/30",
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
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 px-3 py-[max(1rem,env(safe-area-inset-top),env(safe-area-inset-bottom))] backdrop-blur-sm md:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobile-turn-ack-title"
    >
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 16, scale: 0.97 }}
        animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
        className={[
          "w-full max-w-md rounded-3xl border p-4 shadow-2xl backdrop-blur-xl",
          toneClass[ack.tone],
        ].join(" ")}
      >
        <div className="flex items-start gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-slate-950/45">
            <AckIcon tone={ack.tone} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-current/70">Turn update</p>
            <h2 id="mobile-turn-ack-title" className="mt-1 text-xl font-bold tracking-tight text-slate-50">
              {ack.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-200/90">{ack.message}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-2xl border border-white/15 bg-slate-50 px-5 text-base font-bold text-slate-950 shadow-lg transition hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
        >
          {ack.cta}
        </button>
      </motion.div>
    </div>
  );
}

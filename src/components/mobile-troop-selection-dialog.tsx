"use client";

import { motion, useReducedMotion } from "framer-motion";

type Props = {
  title: string;
  subtitle: string;
  value: number;
  min: number;
  max: number;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "amber" | "rose" | "violet";
  onValueChange: (value: number) => void;
  onConfirm: () => void;
  onCancel?: () => void;
};

const toneClass = {
  amber: {
    panel: "border-amber-400/45 bg-amber-500/15 text-amber-100 shadow-amber-950/35",
    accent: "accent-amber-400",
    button: "border-amber-300/40 bg-amber-300 text-slate-950 hover:bg-amber-200",
  },
  rose: {
    panel: "border-rose-400/45 bg-rose-500/15 text-rose-100 shadow-rose-950/35",
    accent: "accent-rose-400",
    button: "border-rose-300/40 bg-rose-300 text-slate-950 hover:bg-rose-200",
  },
  violet: {
    panel: "border-violet-400/45 bg-violet-500/15 text-violet-100 shadow-violet-950/35",
    accent: "accent-violet-400",
    button: "border-violet-300/40 bg-violet-300 text-slate-950 hover:bg-violet-200",
  },
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

export function MobileTroopSelectionDialog({
  title,
  subtitle,
  value,
  min,
  max,
  confirmLabel,
  cancelLabel = "Cancel",
  tone = "amber",
  onValueChange,
  onConfirm,
  onCancel,
}: Props) {
  const prefersReducedMotion = useReducedMotion();
  const classes = toneClass[tone];
  const safeMin = Math.max(1, Math.min(min, max));
  const safeValue = clamp(value, safeMin, max);
  const half = clamp(Math.ceil(max / 2), safeMin, max);
  const presets = [
    { label: "1", value: safeMin },
    { label: "1/2", value: half },
    { label: "All", value: max },
  ];

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/65 px-3 py-[max(1rem,env(safe-area-inset-top),env(safe-area-inset-bottom))] backdrop-blur-sm md:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobile-troop-dialog-title"
    >
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 16, scale: 0.97 }}
        animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
        className={["w-full max-w-md rounded-3xl border p-4 shadow-2xl backdrop-blur-xl", classes.panel].join(" ")}
      >
        <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-current/70">Troop order</p>
        <h2 id="mobile-troop-dialog-title" className="mt-1 text-xl font-bold tracking-tight text-slate-50">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-200/90">{subtitle}</p>

        <div className="mt-5 rounded-2xl border border-white/10 bg-slate-950/45 p-3">
          <div className="flex items-end justify-between gap-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-slate-400">Armies</span>
            <span className="font-mono text-4xl font-black tabular-nums text-slate-50">{safeValue}</span>
          </div>
          <input
            type="range"
            min={safeMin}
            max={max}
            value={safeValue}
            onChange={(e) => onValueChange(clamp(Number(e.target.value), safeMin, max))}
            className={`mt-3 min-h-12 w-full ${classes.accent}`}
          />
          <div className="mt-3 grid grid-cols-3 gap-2">
            {presets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => onValueChange(preset.value)}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.06] px-3 text-sm font-bold text-slate-100 transition hover:bg-white/[0.1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          {onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-white/15 bg-white/[0.06] px-5 text-base font-bold text-slate-100 transition hover:bg-white/[0.1] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
            >
              {cancelLabel}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onConfirm}
            className={[
              "inline-flex min-h-12 items-center justify-center rounded-2xl border px-5 text-base font-black shadow-lg transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300",
              onCancel ? "" : "col-span-2",
              classes.button,
            ].join(" ")}
          >
            {confirmLabel}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

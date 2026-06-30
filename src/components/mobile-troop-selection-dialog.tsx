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
    accent: "accent-[color:var(--wax-gold)]",
    button:
      "border-[color:var(--wax-gold)] bg-[color:var(--wax-gold)] text-[color:var(--parchment-bg)] hover:brightness-110",
  },
  rose: {
    accent: "accent-[color:var(--wax-red)]",
    button:
      "border-[color:var(--wax-red)] bg-[color:var(--wax-red)] text-[color:var(--parchment-bg)] hover:bg-[color:var(--wax-red-bright)]",
  },
  violet: {
    accent: "accent-[#5c2b66]",
    button: "border-[#5c2b66] bg-[#5c2b66] text-[color:var(--parchment-bg)] hover:brightness-110",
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
      className="fixed inset-0 z-[75] flex items-center justify-center bg-[color:var(--ink-strong)]/55 px-3 py-[max(1rem,env(safe-area-inset-top),env(safe-area-inset-bottom))] backdrop-blur-md md:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mobile-troop-dialog-title"
    >
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 16, scale: 0.97 }}
        animate={prefersReducedMotion ? undefined : { opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
        className="parchment-surface-strong w-full max-w-md rounded-3xl p-4 shadow-2xl"
      >
        <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-[color:var(--ink-faint)]">Troop order</p>
        <h2
          id="mobile-troop-dialog-title"
          className="display-serif mt-1 text-xl font-bold tracking-tight text-[color:var(--ink-strong)]"
        >
          {title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[color:var(--ink-faint)]">{subtitle}</p>

        <div className="parchment-inset-card mt-5 rounded-2xl p-3">
          <div className="flex items-end justify-between gap-3">
            <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[color:var(--ink-faint)]">
              Armies
            </span>
            <span className="font-mono text-4xl font-black tabular-nums text-[color:var(--ink-strong)]">
              {safeValue}
            </span>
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
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)] px-3 text-sm font-bold text-[color:var(--ink-strong)] transition hover:bg-[color:var(--parchment-deep)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)]"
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
              className="inline-flex min-h-12 items-center justify-center rounded-2xl border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)] px-5 text-base font-bold text-[color:var(--ink-strong)] transition hover:bg-[color:var(--parchment-deep)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)]"
            >
              {cancelLabel}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onConfirm}
            className={[
              "inline-flex min-h-12 items-center justify-center rounded-2xl border px-5 text-base font-black shadow-lg transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)]",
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

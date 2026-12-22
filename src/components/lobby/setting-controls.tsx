"use client";

import { Minus, Plus } from "lucide-react";

/** A row of painted choices, one of which is always on. */
export function ChoiceRow<T extends string>({
  label,
  value,
  options,
  disabled = false,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ id: T; label: string }>;
  disabled?: boolean;
  onChange: (next: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex shrink-0 rounded-2xl bg-card-muted p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          disabled={disabled}
          onClick={() => onChange(o.id)}
          className={`min-h-11 flex-1 whitespace-nowrap rounded-xl px-4 font-extrabold transition-colors disabled:cursor-not-allowed ${
            value === o.id ? "bg-ink-strong text-card" : "text-ink-faint enabled:hover:text-ink-strong"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** One house rule: what it does on the left, its control on the right. */
export function SettingRow({
  title,
  hint,
  children,
}: {
  title: string;
  hint: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 py-3.5">
      <div className="min-w-0 flex-[1_1_13rem]">
        <p className="font-extrabold text-ink-strong">{title}</p>
        <p className="text-[0.9375rem] leading-snug text-ink-faint">{hint}</p>
      </div>
      {children}
    </div>
  );
}

export function Switch({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex h-11 w-[4.25rem] shrink-0 items-center rounded-full disabled:cursor-not-allowed"
    >
      <span
        className={`flex h-9 w-full items-center rounded-full px-1 transition-colors ${checked ? "bg-success" : "bg-card-edge"}`}
      >
        <span
          className={`h-7 w-7 rounded-full bg-card-raised shadow-[0_3px_0_rgba(0,0,0,0.28)] transition-transform duration-150 motion-reduce:transition-none ${
            checked ? "translate-x-[2rem]" : ""
          }`}
        />
      </span>
    </button>
  );
}

/** A number with big minus and plus buttons; typing works too. */
export function Stepper({
  label,
  value,
  min,
  max,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  disabled: boolean;
  onChange: (next: number) => void;
}) {
  const set = (n: number) => onChange(Math.min(max, Math.max(min, n)));
  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <button
        type="button"
        className="btn btn-quiet btn-icon"
        aria-label={`Lower ${label}`}
        disabled={disabled || value <= min}
        onClick={() => set(value - 1)}
      >
        <Minus className="h-5 w-5" aria-hidden />
      </button>
      <input
        type="number"
        inputMode="numeric"
        aria-label={label}
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const n = parseInt(e.target.value, 10);
          set(Number.isFinite(n) ? n : min);
        }}
        className="font-display w-12 appearance-none bg-transparent text-center text-2xl tabular-nums text-ink-strong [-moz-appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
      />
      <button
        type="button"
        className="btn btn-quiet btn-icon"
        aria-label={`Raise ${label}`}
        disabled={disabled || value >= max}
        onClick={() => set(value + 1)}
      >
        <Plus className="h-5 w-5" aria-hidden />
      </button>
    </div>
  );
}

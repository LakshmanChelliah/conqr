"use client";

import { AlertTriangle } from "lucide-react";

type Props = {
  message: string | null;
  variant?: "warning" | "info";
  fullWidth?: boolean;
};

/**
 * Server `actionRejected` reasons and other transient toasts. The parent owns
 * timing/dismissal; this component is purely presentational.
 */
export function ActionHintToast({ message, variant = "warning", fullWidth = false }: Props) {
  if (!message) return null;
  const palette =
    variant === "info"
      ? "border-[#1f3a8a]/45 bg-[#1f3a8a]/12 text-[#142457]"
      : "border-[color:var(--wax-gold)]/55 bg-[color:var(--wax-gold)]/15 text-[color:var(--ink-strong)]";
  const icon =
    variant === "info" ? null : (
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--wax-gold)]" aria-hidden />
    );
  return (
    <div
      role="status"
      className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm shadow-md md:text-sm ${palette} ${
        fullWidth ? "w-full" : ""
      }`}
    >
      {icon}
      <span className="min-w-0 flex-1">{message}</span>
    </div>
  );
}

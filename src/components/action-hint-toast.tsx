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
      ? "border-cyan-500/35 bg-cyan-950/55 text-cyan-100 shadow-cyan-950/20"
      : "border-amber-500/35 bg-amber-950/55 text-amber-100 shadow-amber-950/20";
  const icon = variant === "info" ? null : (
    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" aria-hidden />
  );
  return (
    <div
      role="status"
      className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm shadow-lg backdrop-blur-sm md:text-sm ${palette} ${
        fullWidth ? "w-full" : ""
      }`}
    >
      {icon}
      <span className="min-w-0 flex-1">{message}</span>
    </div>
  );
}

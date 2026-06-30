"use client";

import { Eye } from "lucide-react";

type Props = {
  open: boolean;
  onSpectate: () => void;
};

export function EliminatedOverlay({ open, onSpectate }: Props) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[color:var(--ink-strong)]/55 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="eliminated-title"
    >
      <div className="parchment-surface-strong w-full max-w-md rounded-2xl p-6">
        <p
          id="eliminated-title"
          className="display-serif text-xl font-semibold text-[color:var(--wax-red)] md:text-lg"
        >
          Territory lost. You are eliminated
        </p>
        <p className="mt-3 text-base leading-relaxed text-[color:var(--ink-faint)] md:text-sm">
          You no longer control any regions. Your map actions are locked, but you can keep watching the remaining
          commanders until the match concludes.
        </p>
        <button
          type="button"
          onClick={onSpectate}
          className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)] px-5 text-base font-semibold text-[color:var(--ink-strong)] transition hover:bg-[color:var(--parchment-deep)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] md:min-h-11 md:text-sm"
        >
          <Eye className="h-5 w-5 shrink-0 text-[color:var(--wax-red)] md:h-4 md:w-4" aria-hidden />
          Spectate
        </button>
      </div>
    </div>
  );
}

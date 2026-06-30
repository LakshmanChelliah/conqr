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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="eliminated-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-rose-500/35 bg-slate-950/95 p-6 shadow-[0_0_40px_-10px_rgba(251,113,133,0.35)]">
        <p id="eliminated-title" className="text-xl font-semibold text-rose-100 md:text-lg">
          Territory lost. You are eliminated
        </p>
        <p className="mt-3 text-base leading-relaxed text-slate-400 md:text-sm">
          You no longer control any regions. Your map actions are locked, but you can keep watching the remaining
          commanders until the match concludes.
        </p>
        <button
          type="button"
          onClick={onSpectate}
          className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-600/50 bg-slate-900/80 px-5 text-base font-semibold text-slate-100 transition hover:bg-slate-800/90 md:min-h-11 md:text-sm"
        >
          <Eye className="h-5 w-5 shrink-0 text-cyan-400 md:h-4 md:w-4" aria-hidden />
          Spectate
        </button>
      </div>
    </div>
  );
}

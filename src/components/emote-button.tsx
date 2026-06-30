"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Smile } from "lucide-react";
import { EMOTES, EmoteGlyphIcon } from "@/lib/emotes";
import type { EmoteId } from "@/types/game-room";

type Props = {
  /** Disable when the connection is closed or the viewer is not seated. */
  disabled?: boolean;
  onSelect: (emoteId: EmoteId) => void;
  /** Layout flavour used by the mobile dock. */
  variant?: "default" | "compact";
};

/**
 * Single-button popover that opens a parchment-tinted 4×2 emote grid. Picker
 * closes after each selection so spam attempts still have to wait the per-seat
 * rate limit out.
 */
export function EmoteButton({ disabled, onSelect, variant = "default" }: Props) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDoc, true);
    return () => document.removeEventListener("pointerdown", onDoc, true);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const handleSelect = useCallback(
    (id: EmoteId) => {
      onSelect(id);
      setOpen(false);
    },
    [onSelect]
  );

  const triggerClass =
    variant === "compact"
      ? "parchment-surface inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[color:var(--wax-gold)] transition hover:text-[color:var(--wax-red)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] disabled:opacity-40 disabled:cursor-not-allowed"
      : "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl border border-[color:var(--wax-gold)]/45 bg-[color:var(--wax-gold)]/12 px-3 text-sm font-semibold text-[color:var(--wax-gold)] transition hover:bg-[color:var(--wax-gold)]/22 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] disabled:opacity-40 disabled:cursor-not-allowed";

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        aria-label="Send an emote"
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        className={triggerClass}
        onClick={() => setOpen((v) => !v)}
      >
        <Smile className="h-5 w-5" aria-hidden />
        {variant === "default" && <span className="hidden sm:inline">Emote</span>}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Choose an emote"
          className="parchment-surface absolute bottom-full right-0 z-[60] mb-2 grid w-[16rem] grid-cols-4 gap-2 rounded-2xl p-3 shadow-lg"
        >
          {EMOTES.map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() => handleSelect(e.id)}
              className={`group flex flex-col items-center gap-1 rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-bg)]/70 p-2 transition hover:border-[color:var(--ink-strong)] hover:bg-[color:var(--parchment-deep)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] ${e.toneClass}`}
              title={e.caption}
              aria-label={`${e.label} — ${e.caption}`}
            >
              <span className="block h-8 w-8">
                <EmoteGlyphIcon paths={e.paths} />
              </span>
              <span className="text-[10px] font-semibold uppercase tracking-wide text-[color:var(--ink-strong)]">
                {e.label}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";
import { Smile } from "lucide-react";
import { EMOTES, EmoteGlyphIcon } from "@/lib/emotes";
import type { EmoteId } from "@/types/game-room";

type Props = {
  onSelect: (emoteId: EmoteId) => void;
  /** Which way the picker opens from the button. */
  opens?: "up" | "down";
};

/** Opens a small tray of emotes. Closes after a pick, which also paces the sender. */
export function EmoteButton({ onSelect, opens = "up" }: Props) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        aria-label="Send an emote"
        aria-expanded={open}
        className="btn btn-icon"
        onClick={() => setOpen((v) => !v)}
      >
        <Smile className="h-5 w-5" aria-hidden />
      </button>
      {open && (
        <div
          role="group"
          aria-label="Emotes"
          className={`parchment-surface-strong absolute right-0 z-[60] grid w-72 grid-cols-4 gap-1.5 rounded-2xl p-2.5 ${
            opens === "up" ? "bottom-full mb-3" : "top-full mt-3"
          }`}
        >
          {EMOTES.map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() => {
                onSelect(e.id);
                setOpen(false);
              }}
              title={e.caption}
              className="flex flex-col items-center gap-0.5 rounded-xl px-1 py-2 text-sm font-bold text-ink-strong transition-colors hover:bg-card-muted active:bg-card-muted"
            >
              <span className="block h-9 w-9" aria-hidden>
                <EmoteGlyphIcon paths={e.paths} />
              </span>
              {e.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

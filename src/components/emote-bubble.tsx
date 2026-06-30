"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { EMOTE_BY_ID, EmoteGlyphIcon } from "@/lib/emotes";
import { PLAYER_INK_COLORS } from "@/lib/player-colors";
import type { EmoteId } from "@/types/game-room";

type Props = {
  emoteId: EmoteId | null;
  /** Stable key so a fresh emote replays the animation even if the id repeats. */
  emoteKey: number | null;
  /** When set, a small caption is shown alongside the glyph. */
  showCaption?: boolean;
  /** Player accent colour used for the parchment seal background. */
  colorIndex?: number;
  /** Size hint; default rendered for roster row. */
  size?: "sm" | "md" | "lg";
  /** Absolute positioning class for placement (defaults to inline). */
  positionClass?: string;
};

const SIZE_CLASSES = {
  sm: "h-9 w-9 text-[14px]",
  md: "h-12 w-12 text-[18px]",
  lg: "h-16 w-16 text-[22px]",
} as const;

/**
 * Soft parchment bubble that fades + bobs an emote glyph. Designed so it can
 * sit next to a roster avatar or float above a territory without re-layout.
 */
export function EmoteBubble({
  emoteId,
  emoteKey,
  showCaption = false,
  colorIndex = 0,
  size = "md",
  positionClass = "",
}: Props) {
  const prefersReducedMotion = useReducedMotion();
  const def = emoteId ? EMOTE_BY_ID[emoteId] : null;
  const ink = PLAYER_INK_COLORS[((colorIndex % PLAYER_INK_COLORS.length) + PLAYER_INK_COLORS.length) % PLAYER_INK_COLORS.length] ?? "#1a1006";

  return (
    <div className={`pointer-events-none ${positionClass}`} aria-live="polite">
      <AnimatePresence>
        {def && emoteKey !== null && (
          <motion.div
            key={emoteKey}
            initial={
              prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.4, y: 12 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, scale: [0.4, 1.12, 1], y: [12, -4, 0] }
            }
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85, y: -6 }}
            transition={{ duration: prefersReducedMotion ? 0.15 : 0.55, ease: "easeOut" }}
            className={`parchment-surface flex items-center gap-2 rounded-full px-2 py-1 shadow-[0_4px_18px_-6px_rgba(70,40,12,0.45)] ${def.toneClass}`}
            style={{
              boxShadow: `0 0 0 1.5px ${ink}40, 0 4px 18px -6px rgba(70,40,12,0.45)`,
            }}
          >
            <span className={`flex shrink-0 items-center justify-center ${SIZE_CLASSES[size]}`}>
              <EmoteGlyphIcon paths={def.paths} />
            </span>
            {showCaption && (
              <span className="hidden whitespace-nowrap text-[11px] font-semibold uppercase tracking-wide text-[color:var(--ink-strong)] sm:inline">
                {def.label}
              </span>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

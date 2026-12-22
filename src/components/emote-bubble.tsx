"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { EMOTE_BY_ID, EmoteGlyphIcon } from "@/lib/emotes";
import type { EmoteId } from "@/types/game-room";

type Props = {
  emoteId: EmoteId | null;
  /** Fresh key per emote so repeats replay the pop. */
  emoteKey: number | null;
  positionClass?: string;
  small?: boolean;
};

/** Pops out of a player's card, wobbles, and goes. */
export function EmoteBubble({ emoteId, emoteKey, positionClass = "", small = false }: Props) {
  const reduced = useReducedMotion() === true;
  const def = emoteId ? EMOTE_BY_ID[emoteId] : null;
  return (
    <div className={`pointer-events-none ${positionClass}`} aria-live="polite">
      <AnimatePresence>
        {def && emoteKey !== null && (
          <motion.div
            key={emoteKey}
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.2, y: 22, rotate: -20 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0, rotate: [-20, 10, -6, 0] }}
            exit={{ opacity: 0, scale: reduced ? 1 : 0.7 }}
            transition={{ type: "spring", stiffness: 420, damping: 15, rotate: { duration: 0.6 } }}
            className={`flex items-center justify-center rounded-full bg-[#fff8e8] text-[#2a1a08] shadow-[0_4px_0_#d3bf93,0_8px_14px_rgba(20,8,0,0.35)] ${small ? "h-12 w-12 p-2" : "h-14 w-14 p-2.5"}`}
          >
            <EmoteGlyphIcon paths={def.paths} />
            <span className="sr-only">{def.label}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

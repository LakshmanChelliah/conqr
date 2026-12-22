"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Meeple } from "@/components/meeple";
import type { SeatColor } from "@/lib/player-colors";

export type TableNews = { id: string; text: string; color: SeatColor; fallen?: boolean };

/** Big moments called out across the board. Never blocks a tap. */
export function TableToast({ news }: { news: TableNews | null }) {
  const reduced = useReducedMotion() === true;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[16%] z-20 flex justify-center px-4" role="status">
      <AnimatePresence>
        {news && (
          <motion.div
            key={news.id}
            initial={reduced ? { opacity: 0 } : { y: -90, rotate: -5, opacity: 0 }}
            animate={{ y: 0, rotate: 0, opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { y: -40, opacity: 0 }}
            transition={{ type: "spring", stiffness: 360, damping: 20 }}
            className="parchment-surface-strong flex items-center gap-3 rounded-2xl py-2.5 pl-3 pr-6"
          >
            <Meeple color={news.color} fallen={news.fallen} className="h-12 w-12" />
            <span className="font-display text-2xl leading-tight text-ink-strong md:text-3xl">{news.text}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

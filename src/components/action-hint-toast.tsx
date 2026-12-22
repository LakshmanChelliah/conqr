"use client";

import { AnimatePresence, motion } from "framer-motion";

/** Why the server turned a move down. The parent owns timing; this never blocks a tap. */
export function ActionHintToast({ message }: { message: string | null }) {
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-16 z-[75] flex justify-center px-4">
      <AnimatePresence>
        {message && (
          <motion.p
            key={message}
            initial={{ y: -20, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ opacity: 0 }}
            className="parchment-surface-strong max-w-md rounded-2xl px-5 py-3 text-center font-bold text-ink-strong"
          >
            {message}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}

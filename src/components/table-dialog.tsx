"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";

const noSubscribe = () => () => {};

/**
 * One card laid over the table: slides up from the bottom edge on a phone, and
 * drops into the middle on a larger screen. Escape and the backdrop close it
 * when `onClose` is given; without it the player has to pick an answer.
 */
export function TableDialog({
  open,
  title,
  onClose,
  children,
  width = "max-w-md",
}: {
  open: boolean;
  title: string;
  onClose?: () => void;
  children: React.ReactNode;
  width?: string;
}) {
  const reduced = useReducedMotion() === true;
  const inBrowser = useSyncExternalStore(noSubscribe, () => true, () => false);
  const card = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    card.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current?.();
      if (e.key !== "Tab" || !card.current) return;
      const items = [
        ...card.current.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input:not(:disabled), select, [tabindex='0']"),
      ];
      if (items.length === 0) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const at = document.activeElement;
      if (e.shiftKey && (at === first || at === card.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && at === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus?.();
    };
  }, [open]);

  if (!inBrowser) return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="table-scrim fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-5"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose?.();
          }}
        >
          <motion.div
            ref={card}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={reduced ? false : { y: 90, rotate: 1.2 }}
            animate={{ y: 0, rotate: 0 }}
            exit={reduced ? undefined : { y: 60 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            className={`parchment-surface-strong max-h-[88dvh] w-full overflow-y-auto overscroll-contain rounded-t-3xl p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] !outline-none sm:rounded-3xl sm:p-7 ${width}`}
          >
            <div className="flex items-start justify-between gap-4">
              <h2 className="font-display text-2xl leading-tight text-ink-strong sm:text-3xl">{title}</h2>
              {onClose && (
                <button type="button" onClick={onClose} className="btn btn-quiet btn-icon -mr-1 -mt-1 shrink-0" aria-label="Close">
                  <X className="h-5 w-5" aria-hidden />
                </button>
              )}
            </div>
            <div className="mt-3">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

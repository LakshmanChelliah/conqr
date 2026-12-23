"use client";

import { useSyncExternalStore } from "react";

/** Kept in step with the `roomy` variant in globals.css. */
const PHONE = "(max-width: 767px), (max-height: 500px)";

/** True for phone-sized viewports, upright or sideways, where the board uses horizontal scroll instead of a scaled fixed map. */
export function useMobileMapLayout(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia(PHONE);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia(PHONE).matches,
    () => false
  );
}

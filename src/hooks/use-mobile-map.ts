"use client";

import { useSyncExternalStore } from "react";

/** True for narrow viewports where the board uses horizontal scroll instead of a scaled fixed map. */
export function useMobileMapLayout(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const mq = window.matchMedia("(max-width: 767px)");
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    },
    () => window.matchMedia("(max-width: 767px)").matches,
    () => false
  );
}

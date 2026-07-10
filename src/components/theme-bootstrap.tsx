"use client";

import { useEffect } from "react";

/**
 * Applies the stored light/dark preference before interaction.
 * Migrates legacy parchment/command values to light/dark.
 */
export function ThemeBootstrap() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const stored = window.localStorage.getItem("conqr.theme");
      if (stored === "dark" || stored === "command") {
        document.documentElement.setAttribute("data-theme", "dark");
        if (stored === "command") {
          window.localStorage.setItem("conqr.theme", "dark");
        }
      } else if (stored === "light" || stored === "parchment") {
        document.documentElement.setAttribute("data-theme", "light");
        if (stored === "parchment") {
          window.localStorage.setItem("conqr.theme", "light");
        }
      }
    } catch {
      /* ignore */
    }
  }, []);
  return null;
}

"use client";

import { useEffect } from "react";

/**
 * Reads the stored theme preference once and applies it before the user can
 * interact. The default theme already lives on `<html data-theme="parchment">`
 * so this only flips when the user previously chose "command".
 */
export function ThemeBootstrap() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const stored = window.localStorage.getItem("conqr.theme");
      if (stored === "command" || stored === "parchment") {
        document.documentElement.setAttribute("data-theme", stored);
      }
    } catch {
      /* ignore */
    }
  }, []);
  return null;
}

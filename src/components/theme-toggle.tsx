"use client";

import { useCallback, useEffect, useState } from "react";
import { MoonStar, ScrollText } from "lucide-react";

type Theme = "parchment" | "command";

function readTheme(): Theme {
  if (typeof document === "undefined") return "parchment";
  const t = document.documentElement.getAttribute("data-theme");
  return t === "command" ? "command" : "parchment";
}

export function ThemeFooterToggle() {
  const [theme, setTheme] = useState<Theme>("parchment");

  useEffect(() => {
    // The bootstrap component may have already applied the stored theme to
    // <html data-theme>; mirror that into local state once on mount so the
    // toggle label matches reality without triggering an extra paint.
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot sync from DOM */
    setTheme(readTheme());
  }, []);

  const toggle = useCallback(() => {
    setTheme((prev) => {
      const next: Theme = prev === "parchment" ? "command" : "parchment";
      if (typeof document !== "undefined") {
        document.documentElement.setAttribute("data-theme", next);
      }
      try {
        window.localStorage.setItem("conqr.theme", next);
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);

  const label = theme === "parchment" ? "Switch to Command palette (dark)" : "Switch to Parchment palette (light)";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="inline-flex h-9 items-center gap-2 rounded-md border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/70 px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-[color:var(--ink-strong)] transition hover:bg-[color:var(--parchment-deep)] hover:text-[color:var(--wax-red)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)]"
    >
      {theme === "parchment" ? (
        <>
          <MoonStar className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">Command</span>
        </>
      ) : (
        <>
          <ScrollText className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">Parchment</span>
        </>
      )}
    </button>
  );
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "light" | "dark";

function normalizeTheme(raw: string | null): Theme {
  if (raw === "dark" || raw === "command") return "dark";
  return "light";
}

function readTheme(): Theme {
  if (typeof document === "undefined") return "light";
  return normalizeTheme(document.documentElement.getAttribute("data-theme"));
}

export function ThemeFooterToggle() {
  const [theme, setTheme] = useState<Theme>("light");

  useEffect(() => {
    // Bootstrap may have already applied the stored theme to <html data-theme>.
    /* eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot sync from DOM */
    setTheme(readTheme());
  }, []);

  const toggle = useCallback(() => {
    setTheme((prev) => {
      const next: Theme = prev === "light" ? "dark" : "light";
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

  const label = theme === "light" ? "Switch to dark mode" : "Switch to light mode";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="inline-flex h-9 items-center gap-2 rounded-lg border border-[color:var(--paper-stroke)] bg-[color:var(--ops-surface)] px-3 text-xs font-semibold text-[color:var(--ink-strong)] transition hover:bg-[color:var(--ops-surface-muted)] hover:text-[color:var(--wax-red)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-red)]"
    >
      {theme === "light" ? (
        <>
          <Moon className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">Dark</span>
        </>
      ) : (
        <>
          <Sun className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">Light</span>
        </>
      )}
    </button>
  );
}

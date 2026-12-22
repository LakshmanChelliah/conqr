"use client";

import { useCallback, useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { HEADER_BUTTON } from "@/components/feel-pref-toggle";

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
      className={HEADER_BUTTON}
    >
      {theme === "light" ? <Moon className="h-5 w-5" aria-hidden /> : <Sun className="h-5 w-5" aria-hidden />}
    </button>
  );
}

/**
 * Six tactical seat colors chosen so map tints and lobby swatches stay easy to
 * tell apart (seat 3 violet: blue-purple, away from reds, yellows, and greens).
 */
const PLAYER_SEAT = [
  {
    /** SVG territory ownership tint */
    territory: "rgba(239, 68, 68, 0.45)",
    /** Opaque UI (swatches, previews) */
    swatch: "#ef4444",
    label: "Scarlet",
  },
  {
    territory: "rgba(234, 179, 8, 0.45)",
    swatch: "#eab308",
    label: "Gold",
  },
  {
    territory: "rgba(34, 197, 94, 0.45)",
    swatch: "#22c55e",
    label: "Signal green",
  },
  {
    territory: "rgba(139, 92, 246, 0.45)",
    swatch: "#8b5cf6",
    label: "Violet",
  },
  {
    territory: "rgba(59, 130, 246, 0.45)",
    swatch: "#3b82f6",
    label: "Royal blue",
  },
  {
    territory: "rgba(217, 70, 239, 0.45)",
    swatch: "#d946ef",
    label: "Magenta",
  },
] as const;

/** Neon tactical fills for SVG territory ownership (by player colorIndex). */
export const PLAYER_TERRITORY_FILLS: string[] = PLAYER_SEAT.map((s) => s.territory);

/** Solid fills for lobby / UI color pickers (same index order as `PLAYER_TERRITORY_FILLS`). */
export const PLAYER_UI_SWATCHES: string[] = PLAYER_SEAT.map((s) => s.swatch);

/** Short names for `aria-label` on color controls (same index order). */
export const PLAYER_COLOR_LABELS: readonly string[] = PLAYER_SEAT.map((s) => s.label);

export const UNCLAIMED_FILL = "rgba(15, 23, 42, 0.75)";
export const STROKE_DEFAULT = "rgba(148, 163, 184, 0.35)";

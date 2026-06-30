/**
 * Six tactical seat colors. Two palettes are kept in parallel so the same
 * `colorIndex` resolves to a coherent tint in either theme:
 *  - `parchment`: sealing-wax / ink tones, verified for WCAG AA against the
 *    aged-paper background.
 *  - `command`: the original neon tactical fills used by the dark theme.
 *
 * Consumers read via the exported `*` arrays — those re-export the parchment
 * palette by default. Components that need to switch by theme call
 * `playerColorsForTheme(theme)`.
 */

export type AppTheme = "parchment" | "command";

type Seat = {
  /** SVG territory ownership tint (semi-transparent so adjacency lines show through). */
  territory: string;
  /** Opaque UI fills for swatches, badges, previews. */
  swatch: string;
  /** Ink-strong color for outlines / hatching on the parchment map. */
  ink: string;
  label: string;
};

const PARCHMENT_SEATS: readonly Seat[] = [
  // Sealing-wax crimson
  { territory: "rgba(155, 28, 28, 0.45)", swatch: "#9b1c1c", ink: "#5e0d0d", label: "Sealing wax" },
  // Royal indigo blue
  { territory: "rgba(31, 58, 138, 0.45)", swatch: "#1f3a8a", ink: "#142457", label: "Admiralty" },
  // Evergreen brigade
  { territory: "rgba(27, 95, 58, 0.45)", swatch: "#1b5f3a", ink: "#0f3a23", label: "Evergreen" },
  // Mustard / desert ochre
  { territory: "rgba(168, 114, 26, 0.5)", swatch: "#a8721a", ink: "#5b3d0c", label: "Ochre" },
  // Plum / heather
  { territory: "rgba(92, 43, 102, 0.45)", swatch: "#5c2b66", ink: "#3b1942", label: "Plum" },
  // Slate ink
  { territory: "rgba(52, 73, 94, 0.5)", swatch: "#34495e", ink: "#1c2733", label: "Slate" },
] as const;

const COMMAND_SEATS: readonly Seat[] = [
  { territory: "rgba(239, 68, 68, 0.45)", swatch: "#ef4444", ink: "#ef4444", label: "Scarlet" },
  { territory: "rgba(234, 179, 8, 0.45)", swatch: "#eab308", ink: "#eab308", label: "Gold" },
  { territory: "rgba(34, 197, 94, 0.45)", swatch: "#22c55e", ink: "#22c55e", label: "Signal green" },
  { territory: "rgba(139, 92, 246, 0.45)", swatch: "#8b5cf6", ink: "#8b5cf6", label: "Violet" },
  { territory: "rgba(59, 130, 246, 0.45)", swatch: "#3b82f6", ink: "#3b82f6", label: "Royal blue" },
  { territory: "rgba(217, 70, 239, 0.45)", swatch: "#d946ef", ink: "#d946ef", label: "Magenta" },
] as const;

const PALETTE: Record<AppTheme, readonly Seat[]> = {
  parchment: PARCHMENT_SEATS,
  command: COMMAND_SEATS,
};

export function playerColorsForTheme(theme: AppTheme) {
  const seats = PALETTE[theme];
  return {
    territory: seats.map((s) => s.territory),
    swatch: seats.map((s) => s.swatch),
    ink: seats.map((s) => s.ink),
    label: seats.map((s) => s.label),
  };
}

/* === Static exports (parchment) used by SVG/styles where we don't yet thread
 *    the theme through. Kept stable so existing call sites compile. === */
export const PLAYER_TERRITORY_FILLS: string[] = PARCHMENT_SEATS.map((s) => s.territory);
export const PLAYER_UI_SWATCHES: string[] = PARCHMENT_SEATS.map((s) => s.swatch);
export const PLAYER_INK_COLORS: string[] = PARCHMENT_SEATS.map((s) => s.ink);
export const PLAYER_COLOR_LABELS: readonly string[] = PARCHMENT_SEATS.map((s) => s.label);

export const UNCLAIMED_FILL = "rgba(243, 226, 184, 0.55)";
export const STROKE_DEFAULT = "rgba(78, 52, 24, 0.75)";

/* Command-theme fall-backs (used when we explicitly need the dark scheme) */
export const COMMAND_PLAYER_SWATCHES: string[] = COMMAND_SEATS.map((s) => s.swatch);
export const COMMAND_UNCLAIMED_FILL = "rgba(15, 23, 42, 0.75)";
export const COMMAND_STROKE_DEFAULT = "rgba(148, 163, 184, 0.35)";

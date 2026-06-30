/** Shared lobby card chrome (dashboard widgets). Uses the parchment surface
 *  helper from `globals.css`; the `command` theme keeps its slate look through
 *  a small data-theme override at the body level. */
export const LOBBY_WIDGET = "parchment-surface min-w-0 rounded-2xl p-5 md:p-6";

export const LOBBY_WIDGET_SESSION =
  "parchment-surface-strong relative min-w-0 overflow-hidden rounded-2xl p-6 md:p-8";

/** Six seats: matches `PLAYER_TERRITORY_FILLS` / hue-wheel order in `player-colors.ts`.
 *  Parchment seat accents use sealing-wax tones so the roster reads at a glance
 *  while staying easy on the eyes against cream paper. */
export const PLAYER_ACCENT = [
  // Sealing wax (crimson)
  "border-[#9b1c1c]/55 bg-[#9b1c1c]/12 text-[#5e0d0d] shadow-[inset_0_0_0_1px_rgba(155,28,28,0.18)]",
  // Royal indigo
  "border-[#1f3a8a]/55 bg-[#1f3a8a]/12 text-[#142457] shadow-[inset_0_0_0_1px_rgba(31,58,138,0.18)]",
  // Evergreen
  "border-[#1b5f3a]/55 bg-[#1b5f3a]/12 text-[#0f3a23] shadow-[inset_0_0_0_1px_rgba(27,95,58,0.18)]",
  // Ochre
  "border-[#a8721a]/55 bg-[#a8721a]/12 text-[#5b3d0c] shadow-[inset_0_0_0_1px_rgba(168,114,26,0.18)]",
  // Plum
  "border-[#5c2b66]/55 bg-[#5c2b66]/12 text-[#3b1942] shadow-[inset_0_0_0_1px_rgba(92,43,102,0.18)]",
  // Slate ink
  "border-[#34495e]/55 bg-[#34495e]/12 text-[#1c2733] shadow-[inset_0_0_0_1px_rgba(52,73,94,0.18)]",
];

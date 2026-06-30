/** Shared lobby card chrome (dashboard widgets). */
export const LOBBY_WIDGET =
  "min-w-0 rounded-2xl border border-white/10 bg-slate-900/50 p-5 shadow-lg shadow-black/15 backdrop-blur-md md:p-6";

export const LOBBY_WIDGET_SESSION =
  "relative min-w-0 overflow-hidden rounded-2xl border border-cyan-500/15 bg-gradient-to-br from-slate-900/95 via-slate-950/98 to-slate-900/90 p-6 shadow-[0_0_56px_-22px_rgba(34,211,238,0.22)] backdrop-blur-md md:p-8";

/** Six seats: matches `PLAYER_TERRITORY_FILLS` / hue-wheel order in `player-colors.ts`. */
export const PLAYER_ACCENT = [
  "border-red-500/35 bg-red-500/5 text-red-100 shadow-[inset_0_0_0_1px_rgba(239,68,68,0.12)]",
  "border-amber-500/35 bg-amber-500/5 text-amber-100 shadow-[inset_0_0_0_1px_rgba(234,179,8,0.12)]",
  "border-emerald-500/35 bg-emerald-500/5 text-emerald-100 shadow-[inset_0_0_0_1px_rgba(34,197,94,0.12)]",
  "border-violet-500/35 bg-violet-500/5 text-violet-100 shadow-[inset_0_0_0_1px_rgba(139,92,246,0.12)]",
  "border-blue-500/35 bg-blue-500/5 text-blue-100 shadow-[inset_0_0_0_1px_rgba(59,130,246,0.12)]",
  "border-fuchsia-500/35 bg-fuchsia-500/5 text-fuchsia-100 shadow-[inset_0_0_0_1px_rgba(217,70,239,0.12)]",
];

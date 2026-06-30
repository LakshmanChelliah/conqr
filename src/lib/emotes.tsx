/**
 * Hand-drawn glyph set rendered as inline SVG so each emote ships at any size
 * without bitmap assets.
 *
 * Glyphs are stored as raw inner SVG (no `<svg>` wrapper) so they can be
 * embedded either inside an HTML `<svg>` element (e.g. the picker / roster
 * bubble) or directly into an outer SVG via `<svg viewBox=...>` (e.g. the
 * map burst). Strokes use `currentColor` so the caller controls tint.
 */
import type { EmoteId } from "@/types/game-room";

export type EmoteDef = {
  id: EmoteId;
  label: string;
  /** Tailwind text-* token used for the bubble accent. */
  toneClass: string;
  /** Short caption surfaced under the glyph on the picker. */
  caption: string;
  /** Inner SVG content (paths, circles…) on a 64×64 canvas. */
  paths: React.ReactNode;
};

const Stroke = ({ d, w = 3 }: { d: string; w?: number }) => (
  <path
    d={d}
    stroke="currentColor"
    strokeWidth={w}
    strokeLinecap="round"
    strokeLinejoin="round"
    fill="none"
  />
);

const Dot = ({ cx, cy, r = 2.2 }: { cx: number; cy: number; r?: number }) => (
  <circle cx={cx} cy={cy} r={r} fill="currentColor" />
);

export const EMOTES: ReadonlyArray<EmoteDef> = [
  {
    id: "gg",
    label: "GG",
    caption: "Good game",
    toneClass: "text-[color:var(--wax-emerald)]",
    paths: (
      <>
        <Stroke d="M14 38 L26 50 L42 30 L52 36" />
        <Stroke d="M12 28 L30 12 L52 24" />
        <Stroke d="M16 26 L30 20 L46 24" w={2.2} />
      </>
    ),
  },
  {
    id: "salute",
    label: "Salute",
    caption: "Aye, captain",
    toneClass: "text-[color:var(--wax-gold)]",
    paths: (
      <>
        <circle cx="28" cy="22" r="9" stroke="currentColor" strokeWidth="2.6" fill="none" />
        <Stroke d="M20 22 L36 22" w={2.4} />
        <Stroke d="M40 22 L52 14" w={2.4} />
        <Stroke d="M16 50 L24 38 L36 38 L42 50" />
      </>
    ),
  },
  {
    id: "taunt",
    label: "Taunt",
    caption: "Try harder",
    toneClass: "text-[color:var(--wax-red)]",
    paths: (
      <>
        <Stroke d="M14 18 Q32 6 50 18" w={2.6} />
        <Stroke d="M16 36 Q32 50 48 36" />
        <Dot cx={22} cy={28} r={2.8} />
        <Dot cx={42} cy={28} r={2.8} />
      </>
    ),
  },
  {
    id: "cunning",
    label: "Cunning",
    caption: "I see all",
    toneClass: "text-[color:var(--wax-gold)]",
    paths: (
      <>
        <Stroke d="M8 18 L20 26 L24 22 L24 38" />
        <Stroke d="M56 18 L44 26 L40 22 L40 38" />
        <Stroke d="M24 38 Q32 50 40 38" w={2.6} />
        <Dot cx={28} cy={30} />
        <Dot cx={36} cy={30} />
        <Stroke d="M30 42 L34 42" w={2.4} />
      </>
    ),
  },
  {
    id: "mercy",
    label: "Mercy",
    caption: "Stand down",
    toneClass: "text-[color:var(--wax-emerald)]",
    paths: (
      <>
        <Stroke d="M14 36 Q22 16 32 26 Q42 16 50 36 Q40 50 32 44 Q24 50 14 36" />
        <Stroke d="M28 26 L36 22" w={2} />
        <Dot cx={42} cy={26} r={1.6} />
      </>
    ),
  },
  {
    id: "steady",
    label: "Steady",
    caption: "Hold the line",
    toneClass: "text-[color:var(--ink-strong)]",
    paths: (
      <>
        <Stroke d="M32 10 L52 18 V34 Q52 48 32 54 Q12 48 12 34 V18 Z" />
        <Stroke d="M22 30 L30 38 L44 24" w={2.6} />
      </>
    ),
  },
  {
    id: "banzai",
    label: "Banzai",
    caption: "Forward!",
    toneClass: "text-[color:var(--wax-red)]",
    paths: (
      <>
        <Stroke d="M10 52 L52 10" />
        <Stroke d="M44 14 L52 10 L48 18" w={2.4} />
        <Stroke d="M14 46 L10 54 L18 50" w={2.4} />
        <Stroke d="M22 42 L26 38" w={2} />
        <Stroke d="M30 34 L34 30" w={2} />
        <Stroke d="M38 26 L42 22" w={2} />
      </>
    ),
  },
  {
    id: "curse",
    label: "Curse",
    caption: "You shall fall",
    toneClass: "text-[color:var(--wax-red)]",
    paths: (
      <>
        <Stroke d="M14 28 Q14 12 32 12 Q50 12 50 28 V36 Q50 42 44 42 L40 52 H24 L20 42 Q14 42 14 36 Z" />
        <Dot cx={24} cy={30} r={3.2} />
        <Dot cx={40} cy={30} r={3.2} />
        <Stroke d="M26 44 L26 50" w={2} />
        <Stroke d="M32 44 L32 50" w={2} />
        <Stroke d="M38 44 L38 50" w={2} />
      </>
    ),
  },
];

export const EMOTE_BY_ID: Record<EmoteId, EmoteDef> = EMOTES.reduce(
  (acc, e) => {
    acc[e.id] = e;
    return acc;
  },
  {} as Record<EmoteId, EmoteDef>
);

export const EMOTE_ORDER: ReadonlyArray<EmoteId> = EMOTES.map((e) => e.id);

/** Convenience wrapper for HTML contexts (`tone` text-* is applied externally). */
export function EmoteGlyphIcon({ paths }: { paths: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden
      style={{ width: "100%", height: "100%", color: "currentColor" }}
    >
      {paths}
    </svg>
  );
}

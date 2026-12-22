import type { SeatColor } from "@/lib/player-colors";

const BODY =
  "M20 2a7 7 0 0 1 6 10.5c5 1 11 4 11 7.5 0 3-5 3-8 3 2 4 6 8 6 11 0 2-2 2-4 2h-7c-2 0-2-5-4-5s-2 5-4 5H9c-2 0-4 0-4-2 0-3 4-7 6-11-3 0-8 0-8-3 0-3.5 6-6.5 11-7.5A7 7 0 0 1 20 2z";

/** A player's wooden piece. Tips over when they are out of the match. */
export function Meeple({
  color,
  fallen = false,
  className = "h-10 w-10",
}: {
  color: SeatColor;
  fallen?: boolean;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden
      className={`shrink-0 transition-transform duration-500 ${fallen ? "rotate-90 opacity-60" : ""} ${className}`}
    >
      <path d={BODY} transform="translate(0 2.5)" fill={color.edge} />
      <path d={BODY} fill={color.face} stroke="#33210c" strokeWidth={1.4} />
    </svg>
  );
}

/**
 * Six painted wooden seat colours. `colorIndex` on a player resolves to one of
 * these everywhere: board tiles, army stacks, meeples, dice, and badges. The
 * board stays the same in light and dark mode, only the table around it changes.
 */

export type SeatColor = {
  /** Painted top face. */
  face: string;
  /** Shaded side, used for thickness under tiles, discs, and dice. */
  edge: string;
  /** Text and pips on top of `face`. */
  ink: string;
  label: string;
};

export const SEAT_COLORS: readonly SeatColor[] = [
  { face: "#e8492f", edge: "#a82a17", ink: "#ffffff", label: "Red" },
  { face: "#2f6fe0", edge: "#1b449a", ink: "#ffffff", label: "Blue" },
  { face: "#7fbf3a", edge: "#4d7d1b", ink: "#17290a", label: "Green" },
  { face: "#f6b930", edge: "#b97f0e", ink: "#3d2600", label: "Yellow" },
  { face: "#8b4fc6", edge: "#592c88", ink: "#ffffff", label: "Purple" },
  { face: "#f4f0e6", edge: "#b9b09a", ink: "#33302a", label: "Ivory" },
];

/** Bare wood: a region nobody has claimed. */
export const UNCLAIMED_COLOR: SeatColor = {
  face: "#c79f6d",
  edge: "#8d6739",
  ink: "#2b1a08",
  label: "Unclaimed",
};

export function seatColor(colorIndex: number): SeatColor {
  const n = SEAT_COLORS.length;
  return SEAT_COLORS[((colorIndex % n) + n) % n]!;
}

/** Colour of whoever sits at `playerIndex`; bare wood when the region is unclaimed. */
export function colorForPlayer(
  players: ReadonlyArray<{ colorIndex: number }>,
  playerIndex: number
): SeatColor {
  const p = playerIndex >= 0 ? players[playerIndex] : undefined;
  return p ? seatColor(p.colorIndex) : UNCLAIMED_COLOR;
}

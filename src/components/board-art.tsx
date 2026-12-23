/**
 * The painted wooden pieces that make up the board. Presentational only, so the
 * live map and the home page draw exactly the same world.
 */
import { memo } from "react";
import { BOARD_SHAPES, SEA_LINKS, type SeaLink } from "@/data/board-shapes";
import { TERRITORY_IDS } from "@/data/risk-board";
import type { SeatColor } from "@/lib/player-colors";

/** Board plus a margin of felt, so nothing is cut off at the edges. */
export const BOARD_VIEW = { x: -34, y: -38, w: 1268, h: 664 } as const;
export const BOARD_VIEW_BOX = `${BOARD_VIEW.x} ${BOARD_VIEW.y} ${BOARD_VIEW.w} ${BOARD_VIEW.h}`;

/** How far a tile stands proud of the table, in board units. */
export const TILE_DEPTH = 9;
const DISC_STEP = 4.6;

export type Point = [number, number];

export function anchor(id: string): Point {
  const s = BOARD_SHAPES[id]!;
  return [s.cx, s.cy];
}

/** Regions further down the board overlap the ones behind them. */
export const BACK_TO_FRONT = [...TERRITORY_IDS].sort((a, b) => BOARD_SHAPES[a]!.cy - BOARD_SHAPES[b]!.cy);

export function isPacificHop(a: string, b: string): boolean {
  return (a === "alaska" && b === "kamchatka") || (a === "kamchatka" && b === "alaska");
}

/** Bow a line upwards, like a piece lifted over the board. */
export function hopPath([ax, ay]: Point, [bx, by]: Point): { d: string; peak: Point } {
  const dist = Math.hypot(bx - ax, by - ay);
  const lift = Math.min(90, 22 + dist * 0.22);
  const cx = (ax + bx) / 2;
  const cy = Math.min(ay, by) - lift;
  return {
    d: `M${ax} ${ay}Q${cx} ${cy} ${bx} ${by}`,
    peak: [(ax + bx) / 4 + cx / 2, (ay + by) / 4 + cy / 2],
  };
}

/** Quebec reaches the western states across Ontario, so its route is drawn on top of the tiles. */
const isOverland = (l: SeaLink) => l.a === "quebec" && l.b === "western_united_states";

function LinkDots({ d }: { d: string }) {
  return (
    <path d={d} fill="none" stroke="var(--felt-ink)" strokeWidth={4} strokeLinecap="round" strokeDasharray="0.1 9" />
  );
}

function routePath(l: SeaLink): string {
  const [ax, ay] = l.from;
  const [bx, by] = l.to;
  const len = Math.hypot(bx - ax, by - ay) || 1;
  // Short crossings start a little inland, otherwise the dots vanish under the coast.
  const pad = len < 14 ? 5 : 0;
  const ux = ((bx - ax) / len) * pad;
  const uy = ((by - ay) / len) * pad;
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2 - Math.min(26, len * 0.14);
  return `M${ax - ux} ${ay - uy}Q${mx} ${my} ${bx + ux} ${by + uy}`;
}

/** Felt, shallows around every coast, and the dotted sea routes. */
export const BoardSea = memo(function BoardSea({ idPrefix }: { idPrefix: string }) {
  const land = `${idPrefix}-land`;
  const ak = anchor("alaska");
  const ka = anchor("kamchatka");
  return (
    <g fill="none" strokeLinejoin="round" aria-hidden className="pointer-events-none">
      <defs>
        <g id={land}>
          {TERRITORY_IDS.map((id) => (
            <path key={id} d={BOARD_SHAPES[id]!.d} />
          ))}
        </g>
      </defs>
      <use href={`#${land}`} stroke="var(--felt-shallow)" strokeWidth={46} />
      <use href={`#${land}`} stroke="var(--felt-shore)" strokeWidth={24} />
      <use href={`#${land}`} stroke="var(--felt-deep)" fill="var(--felt-deep)" strokeWidth={3} transform="translate(0 15)" />
      {SEA_LINKS.filter((l) => !isOverland(l)).map((l) => (
        <LinkDots key={`${l.a}-${l.b}`} d={routePath(l)} />
      ))}
      <LinkDots d={`M${ak[0] - 38} ${ak[1]}L${BOARD_VIEW.x + 4} ${ak[1] - 8}`} />
      <LinkDots d={`M${BOARD_VIEW.x + BOARD_VIEW.w - 4} ${ka[1] - 8}L${ka[0] + 100} ${ka[1]}`} />
    </g>
  );
});

export const Tile = memo(function Tile({ id, color }: { id: string; color: SeatColor }) {
  return <path d={BOARD_SHAPES[id]!.d} fill={color.face} />;
});

const TileEdge = memo(function TileEdge({ id, color }: { id: string; color: SeatColor }) {
  return <path d={BOARD_SHAPES[id]!.d} fill={color.edge} stroke={color.edge} />;
});

/** Every region as a thick painted tile. */
export function BoardTiles({ colorOf }: { colorOf: (id: string) => SeatColor }) {
  const overland = SEA_LINKS.filter(isOverland);
  return (
    <g strokeLinejoin="round" aria-hidden className="pointer-events-none">
      <g transform={`translate(0 ${TILE_DEPTH})`} strokeWidth={1.5}>
        {TERRITORY_IDS.map((id) => (
          <TileEdge key={id} id={id} color={colorOf(id)} />
        ))}
      </g>
      <g stroke="#fff8e8" strokeWidth={1.4}>
        {TERRITORY_IDS.map((id) => (
          <Tile key={id} id={id} color={colorOf(id)} />
        ))}
      </g>
      {overland.map((l) => (
        <LinkDots key={`${l.a}-${l.b}`} d={routePath(l)} />
      ))}
    </g>
  );
}

/** One tile lifted off the table: hovered, selected, or about to flip. */
export function LiftedTile({ id, color, lift = 7 }: { id: string; color: SeatColor; lift?: number }) {
  const d = BOARD_SHAPES[id]!.d;
  return (
    <g strokeLinejoin="round">
      <path d={d} fill={color.edge} stroke={color.edge} strokeWidth={1.5} transform={`translate(0 ${TILE_DEPTH - lift / 2})`} />
      <path d={d} fill={color.edge} stroke={color.edge} strokeWidth={1.5} transform="translate(0 1)" />
      <path d={d} fill={color.face} stroke="#fff" strokeWidth={3.5} transform={`translate(0 ${-lift})`} />
    </g>
  );
}

export function stackHeight(armies: number): number {
  return Math.max(1, Math.min(4, Math.ceil(armies / 2.2)));
}

/** A pile of wooden discs with the army count painted on top. Origin is the foot of the pile. */
export const ArmyStack = memo(function ArmyStack({
  armies,
  color,
  height = stackHeight(armies),
  label = String(armies),
}: {
  armies: number;
  color: SeatColor;
  height?: number;
  /** Empty string for loose discs that carry no number. */
  label?: string;
}) {
  const top = -(height - 1) * DISC_STEP;
  return (
    <g>
      <ellipse cx={3} cy={7} rx={14} ry={7} fill="#1a0d00" opacity={0.28} />
      {Array.from({ length: height }, (_, i) => (
        <g key={i}>
          <ellipse cy={-i * DISC_STEP + 3.4} rx={12.5} ry={8} fill={color.edge} />
          <ellipse cy={-i * DISC_STEP} rx={12.5} ry={8} fill={color.face} stroke="#2b1a08" strokeOpacity={0.55} />
        </g>
      ))}
      {label && (
        <text
          y={top + 5}
          textAnchor="middle"
          fontSize={label.length > 2 ? 12 : 15}
          fill={color.ink}
          className="font-display"
        >
          {label}
        </text>
      )}
    </g>
  );
});

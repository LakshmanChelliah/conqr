"use client";

/**
 * One animation for every kind of move, drawn over the board. Each effect plays
 * once and ends invisible, so finished batches can stay mounted harmlessly.
 */
import { memo } from "react";
import { motion } from "framer-motion";
import { BOARD_SHAPES } from "@/data/board-shapes";
import { CONTINENT_BONUS, CONTINENT_DISPLAY_NAME, CONTINENT_TERRITORY_IDS } from "@/data/risk-board";
import { ArmyStack, BOARD_VIEW, TILE_DEPTH, anchor, hopPath, isPacificHop, type Point } from "@/components/board-art";
import type { MoveBatch } from "@/hooks/use-board-playback";
import type { BoardMove } from "@/lib/board-moves";
import { UNCLAIMED_COLOR, type SeatColor } from "@/lib/player-colors";

type ColorOf = (playerIndex: number) => SeatColor;

/** Sideways positions and matching hop heights for a piece carried from region to region. */
function carryKeyframes(path: string[]): { x: number[]; y: number[]; times: number[]; legs: number } {
  const x: number[] = [];
  const y: number[] = [];
  const t: number[] = [];
  const legs = path.length - 1;
  const push = (px: number, py: number, at: number) => {
    x.push(px);
    y.push(py);
    t.push(at);
  };
  push(...anchor(path[0]!), 0);
  for (let i = 0; i < legs; i++) {
    const a = anchor(path[i]!);
    const b = anchor(path[i + 1]!);
    if (isPacificHop(path[i]!, path[i + 1]!)) {
      // Off one edge of the board and back on at the other.
      const west = BOARD_VIEW.x - 20;
      const east = BOARD_VIEW.x + BOARD_VIEW.w + 20;
      const [out, back] = path[i] === "alaska" ? [west, east] : [east, west];
      push(out, a[1] - 20, i + 0.5);
      push(back, b[1] - 20, i + 0.501);
    } else {
      const { peak } = hopPath(a, b);
      push(peak[0], peak[1], i + 0.5);
    }
    push(b[0], b[1], i + 1);
  }
  return { x, y, times: t.map((v) => v / legs), legs };
}

/** A loose pile of discs carried along a route. */
function CarriedDiscs({
  path,
  color,
  count,
  delay = 0,
  legSeconds,
}: {
  path: string[];
  color: SeatColor;
  count: number;
  delay?: number;
  legSeconds: number;
}) {
  const k = carryKeyframes(path);
  const duration = Math.min(1.5, legSeconds * k.legs);
  return (
    <motion.g
      initial={{ x: k.x[0], y: k.y[0], opacity: 0 }}
      animate={{ x: k.x, y: k.y, opacity: [0, 1, 1, 0] }}
      transition={{
        x: { duration, delay, times: k.times, ease: "easeInOut" },
        y: { duration, delay, times: k.times, ease: "easeInOut" },
        opacity: { duration: duration + 0.12, delay, times: [0, 0.02, 0.95, 1] },
      }}
    >
      <ArmyStack armies={count} color={color} height={Math.min(4, count)} label="" />
    </motion.g>
  );
}

function FloatText({
  at,
  text,
  color,
  delay = 0,
  dx = 0,
}: {
  at: string;
  text: string;
  color: string;
  delay?: number;
  dx?: number;
}) {
  const [x, y] = anchor(at);
  return (
    <motion.text
      x={x + dx}
      textAnchor="middle"
      className="font-display"
      fontSize={26}
      fill={color}
      stroke="#2b1a08"
      strokeWidth={5}
      paintOrder="stroke"
      strokeLinejoin="round"
      initial={{ opacity: 0, y: y - 18 }}
      animate={{ opacity: [0, 1, 1, 0], y: [y - 18, y - 36, y - 40, y - 56] }}
      transition={{ duration: 1.15, delay, times: [0, 0.15, 0.7, 1], ease: "easeOut" }}
    >
      {text}
    </motion.text>
  );
}

/** Discs knocked off the pile when armies are lost. */
function KnockedDiscs({ at, color, count, delay }: { at: string; color: SeatColor; count: number; delay: number }) {
  const [x, y] = anchor(at);
  return (
    <>
      {Array.from({ length: Math.min(4, count) }, (_, i) => {
        const side = i % 2 === 0 ? 1 : -1;
        const reach = side * (26 + i * 9);
        return (
          <motion.g
            key={i}
            initial={{ x, y: y - 12, opacity: 0, rotate: 0 }}
            animate={{
              x: [x, x + reach * 0.6, x + reach],
              y: [y - 12, y - 40 - i * 5, y + 22],
              opacity: [1, 1, 0],
              rotate: [0, side * 120, side * 260],
            }}
            transition={{ duration: 0.62, delay: delay + i * 0.04, ease: "easeOut" }}
          >
            <ellipse cy={3} rx={10} ry={6.5} fill={color.edge} />
            <ellipse rx={10} ry={6.5} fill={color.face} stroke="#2b1a08" strokeOpacity={0.55} />
          </motion.g>
        );
      })}
    </>
  );
}

/** The tile turns over to show its new owner's colour. */
function TileFlip({ at, from, to, delay = 0 }: { at: string; from: SeatColor; to: SeatColor; delay?: number }) {
  const d = BOARD_SHAPES[at]!.d;
  const half = 0.17;
  return (
    <motion.g
      initial={{ opacity: 0 }}
      animate={{ opacity: [1, 1, 0] }}
      transition={{ delay, duration: half * 2 + 0.12, times: [0, 0.98, 1] }}
      strokeLinejoin="round"
    >
      <path d={d} fill="var(--felt-deep)" stroke="var(--felt-deep)" strokeWidth={2} />
      <path d={d} fill="var(--felt-deep)" transform={`translate(0 ${TILE_DEPTH})`} />
      <motion.path
        d={d}
        fill={from.face}
        stroke="#fff8e8"
        strokeWidth={2}
        initial={{ scaleX: 1, y: -4 }}
        animate={{ scaleX: 0, y: -22 }}
        transition={{ delay, duration: half, ease: "easeIn" }}
      />
      <motion.path
        d={d}
        fill={to.face}
        stroke="#fff8e8"
        strokeWidth={2}
        initial={{ scaleX: 0, y: -22 }}
        animate={{ scaleX: 1, y: 0 }}
        transition={{ delay: delay + half, duration: half, ease: "easeOut" }}
      />
    </motion.g>
  );
}

function AttackRoute({ from, to, color, hold }: { from: string; to: string; color: SeatColor; hold: number }) {
  const a = anchor(from);
  const b = anchor(to);
  const west = BOARD_VIEW.x;
  const east = BOARD_VIEW.x + BOARD_VIEW.w;
  const paths = isPacificHop(from, to)
    ? from === "alaska"
      ? [hopPath(a, [west, a[1]]).d, hopPath([east, b[1]], b).d]
      : [hopPath(a, [east, a[1]]).d, hopPath([west, b[1]], b).d]
    : [hopPath(a, b).d];
  return (
    <motion.g
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 1, 1, 0] }}
      transition={{ duration: hold + 0.45, times: [0, 0.08, 0.8, 1] }}
      fill="none"
      strokeLinecap="round"
    >
      {paths.map((d, i) => (
        <g key={i}>
          <motion.path
            d={d}
            stroke="#2b1a08"
            strokeOpacity={0.45}
            strokeWidth={11}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.3, delay: i * 0.2, ease: "easeOut" }}
          />
          <motion.path
            d={d}
            stroke="#fff"
            strokeWidth={7}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.3, delay: i * 0.2, ease: "easeOut" }}
          />
          <motion.path
            d={d}
            stroke={color.edge}
            strokeWidth={3}
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.3, delay: i * 0.2, ease: "easeOut" }}
          />
        </g>
      ))}
    </motion.g>
  );
}

function ImpactRing({ at, delay }: { at: string; delay: number }) {
  const [x, y] = anchor(at);
  return (
    <motion.circle
      cx={x}
      cy={y}
      fill="none"
      stroke="#fff"
      initial={{ r: 8, strokeWidth: 10, opacity: 0 }}
      animate={{ r: 46, strokeWidth: 0, opacity: [0.95, 0] }}
      transition={{ duration: 0.42, delay, ease: "easeOut" }}
    />
  );
}

function centerOf(ids: string[]): Point {
  const pts = ids.map(anchor);
  return [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
}

function MoveEffect({ move, batch, colorOf }: { move: BoardMove; batch: MoveBatch; colorOf: ColorOf }) {
  const hold = batch.revealMs / 1000;
  switch (move.kind) {
    case "place": {
      const [x, y] = anchor(move.at);
      const color = colorOf(move.owner);
      return (
        <>
          <motion.g
            initial={{ x, y: y - 90, opacity: 0 }}
            animate={{ x, y: [y - 90, y - 8, y - 16, y - 8], opacity: [1, 1, 1, 0] }}
            transition={{ duration: 0.42, times: [0, 0.55, 0.75, 1], ease: "easeIn" }}
          >
            <ArmyStack armies={move.count} color={color} height={Math.min(4, move.count)} label="" />
          </motion.g>
          <FloatText at={move.at} text={`+${move.count}`} color="#fff" delay={0.22} dx={22} />
        </>
      );
    }
    case "claim":
      return (
        <>
          <TileFlip
            at={move.at}
            from={batch.before[move.at]!.ownerIndex >= 0 ? colorOf(batch.before[move.at]!.ownerIndex) : UNCLAIMED_COLOR}
            to={colorOf(move.owner)}
          />
          <ImpactRing at={move.at} delay={0.3} />
        </>
      );
    case "march":
      return <CarriedDiscs path={move.path} color={colorOf(move.owner)} count={move.count} legSeconds={0.42} />;
    case "loss":
      return <KnockedDiscs at={move.at} color={UNCLAIMED_COLOR} count={move.count} delay={0} />;
    case "battle": {
      const atk = colorOf(move.attacker);
      const def = colorOf(move.defender);
      return (
        <>
          <AttackRoute from={move.from} to={move.to} color={atk} hold={hold} />
          {/* Two waves charge while the dice are still rolling. */}
          <CarriedDiscs path={[move.from, move.to]} color={atk} count={3} delay={0.1} legSeconds={hold * 0.55} />
          <CarriedDiscs path={[move.from, move.to]} color={atk} count={1} delay={hold * 0.4} legSeconds={hold * 0.55} />
          <ImpactRing at={move.to} delay={hold} />
          {move.captured && <TileFlip at={move.to} from={def} to={atk} delay={hold} />}
          {move.defenderLoss > 0 && (
            <>
              <KnockedDiscs at={move.to} color={def} count={move.defenderLoss} delay={hold} />
              <FloatText at={move.to} text={`−${move.defenderLoss}`} color="#fff" delay={hold} />
            </>
          )}
          {move.attackerLoss > 0 && (
            <>
              <KnockedDiscs at={move.from} color={atk} count={move.attackerLoss} delay={hold} />
              <FloatText at={move.from} text={`−${move.attackerLoss}`} color="#ffd36b" delay={hold} />
            </>
          )}
          {move.captured && (
            <CarriedDiscs path={[move.from, move.to]} color={atk} count={2} delay={hold + 0.2} legSeconds={0.4} />
          )}
        </>
      );
    }
    case "continent": {
      const ids = CONTINENT_TERRITORY_IDS[move.continentId];
      const [x, y] = centerOf(ids);
      const start = hold + 0.35;
      return (
        <>
          {ids.map((id, i) => (
            <motion.path
              key={id}
              d={BOARD_SHAPES[id]!.d}
              fill="#fff"
              stroke="#ffd36b"
              strokeWidth={6}
              strokeLinejoin="round"
              initial={{ opacity: 0 }}
              animate={{ opacity: [0, 0.85, 0] }}
              transition={{ duration: 0.7, delay: start + i * 0.05 }}
            />
          ))}
          <motion.g
            initial={{ x, y, scale: 0, opacity: 0 }}
            animate={{ x, y, scale: [0, 1.15, 1, 1], opacity: [1, 1, 1, 0] }}
            transition={{ duration: 2.2, delay: start + 0.2, times: [0, 0.14, 0.22, 1] }}
          >
            <rect x={-92} y={-32} width={184} height={62} rx={16} fill={colorOf(move.owner).edge} />
            <rect x={-92} y={-38} width={184} height={62} rx={16} fill="#fff8e8" />
            <text y={-10} textAnchor="middle" fontSize={22} fill="#2a1a08" className="font-display">
              {CONTINENT_DISPLAY_NAME[move.continentId]}
            </text>
            <text y={12} textAnchor="middle" fontSize={16} fontWeight={800} fill="#6b5230">
              +{CONTINENT_BONUS[move.continentId]} every turn
            </text>
          </motion.g>
        </>
      );
    }
    default:
      return null;
  }
}

export const BoardEffects = memo(function BoardEffects({
  batches,
  colorOf,
}: {
  batches: readonly MoveBatch[];
  colorOf: ColorOf;
}) {
  return (
    <g className="pointer-events-none" aria-hidden>
      {batches.map((b) => (
        <g key={b.seq}>
          {b.moves.map((m, i) => (
            <MoveEffect key={i} move={m} batch={b} colorOf={colorOf} />
          ))}
        </g>
      ))}
    </g>
  );
});

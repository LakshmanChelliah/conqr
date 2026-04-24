"use client";

import { motion } from "framer-motion";
import {
  CROSS_CONTINENT_ADJACENCY_PAIRS,
  TERRITORIES,
  TERRITORY_BY_ID,
  type ContinentId,
} from "@/data/risk-board";
import { CONTINENT_UNDERLAY_LAYERS } from "@/lib/continent-underlay";
import { STROKE_DEFAULT } from "@/lib/player-colors";

/** Same coordinate space as `RiskBoardMap`: miniature board preview. */
const VB = { w: 1200, h: 720 };
const MAP_EDGE_PAD = 14;
const PACIFIC_WRAP_TERRITORY_IDS = new Set(["alaska", "kamchatka"]);

const CROSS_LINK_STROKE = {
  stroke: "rgba(94, 234, 212, 0.35)",
  strokeWidth: 1.5,
  strokeDasharray: "5 6",
  strokeLinecap: "round" as const,
};

/** Slightly stronger than live-game underlay so hexes read when scaled down. */
const LOGO_HEX_FILL: Record<ContinentId, string> = {
  north_america: "rgba(59, 130, 246, 0.48)",
  south_america: "rgba(34, 197, 94, 0.42)",
  europe: "rgba(168, 85, 247, 0.45)",
  africa: "rgba(234, 179, 8, 0.4)",
  asia: "rgba(248, 113, 113, 0.4)",
  australia: "rgba(45, 212, 191, 0.45)",
};

function centroid(path: string): [number, number] {
  const nums = path.match(/[\d.]+/g)?.map(Number) ?? [600, 360];
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let i = 0; i + 1 < nums.length; i += 2) {
    sx += nums[i]!;
    sy += nums[i + 1]!;
    n += 1;
  }
  return n ? [sx / n, sy / n] : [600, 360];
}

function isPacificWrapPair(idA: string, idB: string): boolean {
  return PACIFIC_WRAP_TERRITORY_IDS.has(idA) && PACIFIC_WRAP_TERRITORY_IDS.has(idB);
}

export type HomeBoardMapLogoProps = {
  className?: string;
  /** Tighter footprint below `md`; from `md` up, fills the grid column to align with the text column beside it */
  compact?: boolean;
};

export function HomeBoardMapLogo({ className = "", compact = false }: HomeBoardMapLogoProps) {
  const widthClass = compact
    ? "max-w-[min(100%,19rem)] sm:max-w-[min(100%,22rem)] md:w-full md:max-w-none"
    : "max-w-[min(100%,19rem)]";
  const captionClass = compact
    ? "mt-1 text-center font-mono text-[9px] uppercase tracking-[0.22em] text-slate-500 md:mt-2 md:text-left md:text-[10px] md:tracking-[0.28em]"
    : "mt-2 text-center font-mono text-[10px] uppercase tracking-[0.28em] text-slate-500";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className={`relative w-full ${widthClass} ${className}`.trim()}
    >
      <div
        role="img"
        className="relative overflow-hidden rounded-2xl border border-amber-500/25 bg-slate-950/80 shadow-[0_0_0_1px_rgba(251,191,36,0.08),0_24px_48px_-12px_rgba(0,0,0,0.55),0_0_40px_-8px_rgba(34,211,238,0.25)] ring-1 ring-white/5"
        aria-label="Preview of the world map you play on: 42 territories across six continents."
      >
        <div className="aspect-[1200/720] w-full">
          <svg viewBox={`0 0 ${VB.w} ${VB.h}`} className="h-full w-full" aria-hidden>
            <g>
              {CONTINENT_UNDERLAY_LAYERS.map((layer) =>
                layer.d ? (
                  <path
                    key={layer.continentId}
                    d={layer.d}
                    fill={layer.fill}
                    stroke={layer.stroke}
                    strokeWidth={1}
                    strokeLinejoin="round"
                  />
                ) : null
              )}
            </g>
            <g>
              {CROSS_CONTINENT_ADJACENCY_PAIRS.map(([idA, idB]) => {
                const ta = TERRITORY_BY_ID[idA];
                const tb = TERRITORY_BY_ID[idB];
                if (!ta || !tb) return null;
                const [x1, y1] = centroid(ta.pathData);
                const [x2, y2] = centroid(tb.pathData);
                if (isPacificWrapPair(idA, idB)) {
                  return (
                    <g key={`cross-${idA}-${idB}`}>
                      <line x1={x1} y1={y1} x2={MAP_EDGE_PAD} y2={y1} {...CROSS_LINK_STROKE} />
                      <line x1={VB.w - MAP_EDGE_PAD} y1={y2} x2={x2} y2={y2} {...CROSS_LINK_STROKE} />
                    </g>
                  );
                }
                return (
                  <line
                    key={`cross-${idA}-${idB}`}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    {...CROSS_LINK_STROKE}
                  />
                );
              })}
            </g>
            <g>
              {TERRITORIES.map((t) => (
                <path
                  key={t.id}
                  d={t.pathData}
                  fill={LOGO_HEX_FILL[t.continentId]}
                  stroke={STROKE_DEFAULT}
                  strokeWidth={1}
                  strokeLinejoin="round"
                />
              ))}
            </g>
          </svg>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-slate-950/40 to-transparent" />
      </div>
      <p className={captionClass}>42 territories · 6 continents</p>
    </motion.div>
  );
}

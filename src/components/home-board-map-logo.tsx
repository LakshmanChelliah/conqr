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
  stroke: "rgba(92, 101, 112, 0.45)",
  strokeWidth: 1.5,
  strokeDasharray: "5 7",
  strokeLinecap: "round" as const,
};

/** Cool, distinct continent tints for the Field Ops home preview. */
const LOGO_HEX_FILL: Record<ContinentId, string> = {
  north_america: "rgba(37, 99, 235, 0.32)",
  south_america: "rgba(5, 150, 105, 0.32)",
  europe: "rgba(124, 58, 237, 0.28)",
  africa: "rgba(217, 119, 6, 0.34)",
  asia: "rgba(225, 29, 72, 0.28)",
  australia: "rgba(8, 145, 178, 0.32)",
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
    ? "mt-1.5 text-center text-[11px] font-medium text-[color:var(--ink-faint)] md:mt-2 md:text-left"
    : "mt-2 text-center text-[11px] font-medium text-[color:var(--ink-faint)]";

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className={`relative w-full ${widthClass} ${className}`.trim()}
    >
      <div
        role="img"
        className="parchment-surface-strong relative overflow-hidden rounded-xl"
        aria-label="Preview of the world map you play on: 42 territories across six continents."
      >
        <div className="aspect-[1200/720] w-full">
          <svg viewBox={`0 0 ${VB.w} ${VB.h}`} className="h-full w-full" aria-hidden>
            <rect width={VB.w} height={VB.h} className="home-map-ocean" />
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
      </div>
      <p className={captionClass}>42 territories · 6 continents</p>
    </motion.div>
  );
}

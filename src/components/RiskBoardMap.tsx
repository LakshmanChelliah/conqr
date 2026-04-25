"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Info } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CONTINENT_BONUS,
  CONTINENT_DISPLAY_NAME,
  CONTINENT_ID_ORDER,
  CROSS_CONTINENT_ADJACENCY_PAIRS,
  TERRITORIES,
  TERRITORY_BY_ID,
  type Territory,
} from "@/data/risk-board";
import { CONTINENT_FILL, CONTINENT_STROKE, CONTINENT_UNDERLAY_LAYERS } from "@/lib/continent-underlay";
import { PLAYER_TERRITORY_FILLS, STROKE_DEFAULT, UNCLAIMED_FILL } from "@/lib/player-colors";
import { SPIN_BONUS_CAPTURES_REQUIRED } from "@/lib/spin-bonus-config";
import type { RoomSnapshot } from "@/types/game-room";

const VB = { w: 1200, h: 720 };
const EMPTY_ADJ_IDS = new Set<string>();
/** Alaska–Kamchatka: draw as two segments off the left/right map edges (Pacific wrap), not a chord across the board. */
const PACIFIC_WRAP_TERRITORY_IDS = new Set(["alaska", "kamchatka"]);
const MAP_EDGE_PAD = 14;
const CROSS_LINK_STROKE = {
  stroke: "rgba(94, 234, 212, 0.45)",
  strokeWidth: 1.75,
  strokeDasharray: "5 6",
  strokeLinecap: "round" as const,
};
const INTRA_LINK_STROKE = {
  stroke: "rgba(148, 163, 184, 0.18)",
  strokeWidth: 1.1,
  strokeDasharray: "2 8",
  strokeLinecap: "round" as const,
};

const INTRA_CONTINENT_ADJACENCY_PAIRS: ReadonlyArray<readonly [string, string]> = (() => {
  const seen = new Set<string>();
  const out: [string, string][] = [];
  for (const t of TERRITORIES) {
    for (const adjId of t.adjacency) {
      const adj = TERRITORY_BY_ID[adjId];
      if (!adj || adj.continentId !== t.continentId) continue;
      const a = t.id < adjId ? t.id : adjId;
      const b = t.id < adjId ? adjId : t.id;
      const key = `${a}:${b}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push([a, b]);
    }
  }
  return out;
})();

const CONTINENT_LABELS = CONTINENT_ID_ORDER.map((continentId) => {
  const territories = TERRITORIES.filter((t) => t.continentId === continentId);
  const center = territories.reduce<[number, number]>(
    (acc, t) => {
      const [x, y] = centroid(t.pathData);
      return [acc[0] + x, acc[1] + y];
    },
    [0, 0]
  );
  const count = Math.max(1, territories.length);
  return {
    continentId,
    label: CONTINENT_DISPLAY_NAME[continentId],
    bonus: CONTINENT_BONUS[continentId],
    x: center[0] / count,
    y: center[1] / count,
  };
});

export function SpinBonusCaptureHud({
  snapshot,
  myPlayerIndex,
}: {
  snapshot: RoomSnapshot;
  myPlayerIndex: number | null;
}) {
  const { phase, playing } = snapshot;
  if (phase !== "playing" || !playing || myPlayerIndex === null) return null;
  if (playing.activePlayerIndex !== myPlayerIndex) return null;
  const row = snapshot.players[myPlayerIndex];
  if (row?.status !== "active") return null;
  if (snapshot.gameRules && snapshot.gameRules.bonusSpinsEnabled === false) return null;

  const target =
    playing.spinBonusCaptureTarget ??
    snapshot.gameRules?.spinBonusCapturesRequired ??
    SPIN_BONUS_CAPTURES_REQUIRED;
  const cur = playing.capturesTowardSpinBonus ?? 0;
  const need = Math.max(0, target - cur);

  return (
    <div
      className="pointer-events-none relative z-[25] flex min-h-12 min-w-[5.25rem] flex-col justify-center rounded-xl border border-fuchsia-500/30 bg-slate-950/90 px-2.5 py-2 shadow-md backdrop-blur-md md:min-h-11 md:min-w-[4.75rem]"
      role="status"
      aria-label={
        need > 0
          ? `${need} more territor${need === 1 ? "y" : "ies"} to capture for spin bonus, progress ${cur} of ${target}`
          : "Spin bonus unlocked for next turn"
      }
    >
      <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-fuchsia-200/80 md:text-[8px]">
        Spin bonus
      </span>
      <div className="mt-0.5 flex items-baseline gap-1">
        <span className="font-mono text-xl font-bold tabular-nums text-fuchsia-200 md:text-lg">
          {cur}/{target}
        </span>
        <span className="text-[10px] text-slate-500 md:text-[9px]">captures</span>
      </div>
      {need > 0 ? (
        <p className="mt-1 text-[10px] leading-tight text-slate-400 md:text-[9px]">
          <span className="font-mono font-semibold text-fuchsia-300/95">{need}</span> more to unlock
        </p>
      ) : (
        <p className="mt-1 text-[10px] font-medium leading-snug text-emerald-400/95 md:text-[9px]">
          Unlocked · next turn
        </p>
      )}
    </div>
  );
}

function RegionBonusInfoControl() {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDoc, true);
    return () => document.removeEventListener("pointerdown", onDoc, true);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div ref={wrapRef} className="group relative z-30 shrink-0">
      <button
        type="button"
        className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-cyan-500/35 bg-slate-950/90 text-cyan-400 shadow-md backdrop-blur-md transition hover:border-cyan-400/50 hover:bg-slate-900/95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 md:h-11 md:w-11"
        aria-expanded={open}
        aria-controls="map-region-bonus-panel"
        aria-label="Region bonus: continent tints and full-continent reinforcement bonuses"
        onClick={() => setOpen((o) => !o)}
      >
        <Info className="h-6 w-6 md:h-5 md:w-5" strokeWidth={2} aria-hidden />
      </button>

      <aside
        id="map-region-bonus-panel"
        role="region"
        aria-label="Continent colors and reinforcement bonuses"
        className={[
          "absolute left-0 top-full z-[60] mt-2 max-h-[min(70vh,24rem)] w-[min(17rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-white/10 bg-slate-950/95 px-2.5 py-2 shadow-[0_8px_32px_rgba(0,0,0,0.45)] backdrop-blur-md",
          "transition-all duration-150",
          !open && "max-md:hidden",
          "max-md:opacity-100",
          "md:pointer-events-none md:block md:-translate-y-1 md:opacity-0 md:invisible",
          "md:group-hover:pointer-events-auto md:group-hover:visible md:group-hover:translate-y-0 md:group-hover:opacity-100",
          open && "max-md:pointer-events-auto",
        ].join(" ")}
      >
        <p className="font-mono text-xs uppercase tracking-[0.22em] text-slate-500 md:text-[9px]">Region bonus</p>
        <p className="mt-0.5 text-xs leading-snug text-slate-500 md:text-[10px]">
          Tint matches the map. Hold all regions in a continent for +armies / turn.
        </p>
        <ul className="mt-2 flex flex-col gap-1">
          {CONTINENT_ID_ORDER.map((id) => (
            <li key={id} className="flex min-h-8 items-center gap-2 text-sm text-slate-200 md:min-h-[1.25rem] md:text-[11px]">
              <span
                className="h-3.5 w-3.5 shrink-0 rounded-sm"
                style={{
                  backgroundColor: CONTINENT_FILL[id],
                  boxShadow: `inset 0 0 0 1px ${CONTINENT_STROKE[id]}`,
                }}
              />
              <span className="min-w-0 flex-1 truncate leading-tight">{CONTINENT_DISPLAY_NAME[id]}</span>
              <span className="shrink-0 font-mono tabular-nums text-cyan-300/95">+{CONTINENT_BONUS[id]}</span>
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}

function isPacificWrapPair(idA: string, idB: string): boolean {
  return PACIFIC_WRAP_TERRITORY_IDS.has(idA) && PACIFIC_WRAP_TERRITORY_IDS.has(idB);
}

type Props = {
  snapshot: RoomSnapshot;
  /** Current seat whose action is expected (setup + playing). */
  activeTurnIndex?: number | null;
  myPlayerIndex?: number | null;
  selectedTerritoryId: string | null;
  attackFromId: string | null;
  fortifyFromId?: string | null;
  /** Valid click targets for the active local player; attack destinations stay red only. */
  acceptableTerritoryIds: ReadonlySet<string>;
  /** Short, phase-specific coach copy rendered in the map corner. */
  mapHint?: string;
  onTerritoryClick: (territoryId: string) => void;
  /** When true, map scrolls horizontally (narrow viewports); when false, fixed scale: no pan/zoom. */
  mobileHorizontalScroll: boolean;
  /** Mobile: map fills vertical space in fullscreen mode (parent must supply height). */
  mobileFullscreen?: boolean;
  /** Mobile fullscreen: flat bottom edge when the battle dock sits below the map (not overlaying). */
  joinBottomWithPanel?: boolean;
};

export function RiskBoardMap({
  snapshot,
  activeTurnIndex,
  myPlayerIndex,
  selectedTerritoryId,
  attackFromId,
  fortifyFromId,
  acceptableTerritoryIds,
  mapHint,
  onTerritoryClick,
  mobileHorizontalScroll,
  mobileFullscreen = false,
  joinBottomWithPanel = false,
}: Props) {
  const prefersReducedMotion = useReducedMotion();
  const yourTurn =
    typeof activeTurnIndex === "number" &&
    myPlayerIndex !== null &&
    myPlayerIndex === activeTurnIndex;

  /** Territory tint uses each seat's chosen tactical `colorIndex`, not seat order. */
  const fillByOwnerIndex = useMemo(() => {
    return snapshot.players.map(
      (p) => PLAYER_TERRITORY_FILLS[((p.colorIndex % 6) + 6) % 6] ?? UNCLAIMED_FILL
    );
  }, [snapshot.players]);

  const fillFor = (tid: string): string => {
    const o = snapshot.territoryState[tid]?.ownerIndex ?? -1;
    if (o < 0) return UNCLAIMED_FILL;
    const fill = fillByOwnerIndex[o];
    if (fill !== undefined) return fill;
    return PLAYER_TERRITORY_FILLS[o % PLAYER_TERRITORY_FILLS.length] ?? UNCLAIMED_FILL;
  };

  /**
   * Later SVG siblings paint on top and win hit-testing. Overlapping regions must put the
   * intended target last: unclaimed during claim, your regions when reinforcing / setup deploy.
   */
  const orderedTerritories: Territory[] = useMemo(() => {
    const phase = snapshot.phase;
    const ts = snapshot.territoryState;
    const playing = snapshot.playing;

    /** Setup: paint order = others → unclaimed → yours (yours wins overlaps for stacking). */
    if (phase === "setupClaim" && yourTurn && myPlayerIndex !== null) {
      const other: Territory[] = [];
      const unclaimed: Territory[] = [];
      const mine: Territory[] = [];
      for (const t of TERRITORIES) {
        const o = ts[t.id]?.ownerIndex ?? -1;
        if (o < 0) unclaimed.push(t);
        else if (o === myPlayerIndex) mine.push(t);
        else other.push(t);
      }
      return [...other, ...unclaimed, ...mine];
    }

    if (
      phase === "playing" &&
      playing?.subPhase === "attack" &&
      yourTurn &&
      myPlayerIndex !== null &&
      attackFromId
    ) {
      const other: Territory[] = [];
      const unclaimed: Territory[] = [];
      const mine: Territory[] = [];
      for (const t of TERRITORIES) {
        const o = ts[t.id]?.ownerIndex ?? -1;
        if (o < 0) unclaimed.push(t);
        else if (o === myPlayerIndex) mine.push(t);
        else other.push(t);
      }
      return [...other, ...mine, ...unclaimed];
    }

    const ownOnTop =
      yourTurn &&
      myPlayerIndex !== null &&
      (phase === "setupDeploy" ||
        (phase === "playing" &&
          playing &&
          (playing.subPhase === "reinforce" ||
            playing.subPhase === "spin" ||
            playing.subPhase === "fortify" ||
            (playing.subPhase === "attack" && !attackFromId))));

    if (ownOnTop) {
      const mine: Territory[] = [];
      const other: Territory[] = [];
      for (const t of TERRITORIES) {
        if (ts[t.id]?.ownerIndex === myPlayerIndex) mine.push(t);
        else other.push(t);
      }
      return [...other, ...mine];
    }

    return TERRITORIES;
  }, [attackFromId, myPlayerIndex, snapshot, yourTurn]);

  const attackAdjacentIds = useMemo(() => {
    const playing = snapshot.playing;
    if (
      snapshot.phase !== "playing" ||
      playing?.subPhase !== "attack" ||
      !yourTurn ||
      !attackFromId ||
      playing.pendingCapture ||
      myPlayerIndex === null
    ) {
      return EMPTY_ADJ_IDS;
    }
    const meta = TERRITORY_BY_ID[attackFromId];
    if (!meta) return EMPTY_ADJ_IDS;
    return new Set(meta.adjacency.filter((id) => id !== attackFromId));
  }, [attackFromId, myPlayerIndex, snapshot.phase, snapshot.playing, yourTurn]);

  /** During attack, red ring only valid targets: not your own regions (adjacent friendly tiles). */
  const attackOpponentAdjacentIds = useMemo(() => {
    if (attackAdjacentIds.size === 0 || myPlayerIndex === null) return EMPTY_ADJ_IDS;
    const ts = snapshot.territoryState;
    const out = new Set<string>();
    for (const id of attackAdjacentIds) {
      const o = ts[id]?.ownerIndex ?? -1;
      if (o !== myPlayerIndex) out.add(id);
    }
    return out;
  }, [attackAdjacentIds, myPlayerIndex, snapshot.territoryState]);

  /** Green affordances exclude red attack rings so hostile targets stay purely red. */
  const acceptableGreenIds = useMemo(() => {
    if (acceptableTerritoryIds.size === 0) return EMPTY_ADJ_IDS;
    const out = new Set<string>();
    for (const id of acceptableTerritoryIds) {
      if (!attackOpponentAdjacentIds.has(id)) out.add(id);
    }
    return out;
  }, [acceptableTerritoryIds, attackOpponentAdjacentIds]);

  /** SVG hex r=24 → ~48px wide; screen hits need a larger slop (Risk board uses small tiles). */
  const HIT_RADIUS = 44;

  const mapShell = (
    <svg
      viewBox={`0 0 ${VB.w} ${VB.h}`}
      className="h-full w-full"
    >
        <defs>
          <radialGradient id="conqr-ocean-glow" cx="52%" cy="42%" r="74%">
            <stop offset="0%" stopColor="rgba(15, 118, 110, 0.22)" />
            <stop offset="46%" stopColor="rgba(15, 23, 42, 0.12)" />
            <stop offset="100%" stopColor="rgba(2, 6, 23, 0.72)" />
          </radialGradient>
          <pattern id="conqr-ocean-grid" width="42" height="42" patternUnits="userSpaceOnUse">
            <path d="M 42 0 L 0 0 0 42" fill="none" stroke="rgba(148,163,184,0.07)" strokeWidth="1" />
          </pattern>
          <filter id="conqr-territory-depth" x="-35%" y="-35%" width="170%" height="170%">
            <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="rgba(0,0,0,0.48)" />
          </filter>
        </defs>
        <rect width={VB.w} height={VB.h} fill="url(#conqr-ocean-glow)" />
        <rect width={VB.w} height={VB.h} fill="url(#conqr-ocean-grid)" opacity={0.75} />
        <g className="pointer-events-none" aria-hidden>
          {CONTINENT_UNDERLAY_LAYERS.map((layer) =>
            layer.d ? (
              <path
                key={layer.continentId}
                d={layer.d}
                fill={layer.fill}
                stroke={layer.stroke}
                strokeWidth={2}
                strokeLinejoin="round"
                opacity={0.95}
              />
            ) : null
          )}
        </g>
        <g className="pointer-events-none" aria-hidden>
          {INTRA_CONTINENT_ADJACENCY_PAIRS.map(([idA, idB]) => {
            const ta = TERRITORY_BY_ID[idA];
            const tb = TERRITORY_BY_ID[idB];
            if (!ta || !tb) return null;
            const [x1, y1] = centroid(ta.pathData);
            const [x2, y2] = centroid(tb.pathData);
            return <line key={`intra-${idA}-${idB}`} x1={x1} y1={y1} x2={x2} y2={y2} {...INTRA_LINK_STROKE} />;
          })}
          {CROSS_CONTINENT_ADJACENCY_PAIRS.map(([idA, idB]) => {
            const ta = TERRITORY_BY_ID[idA];
            const tb = TERRITORY_BY_ID[idB];
            if (!ta || !tb) return null;
            const [x1, y1] = centroid(ta.pathData);
            const [x2, y2] = centroid(tb.pathData);
            /** Pair order is lexicographic: alaska always first. */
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
        <g className="pointer-events-none" aria-hidden>
          {CONTINENT_LABELS.map((label) => (
            <g key={`continent-label-${label.continentId}`} opacity={0.84}>
              <text
                x={label.x}
                y={label.y - 45}
                textAnchor="middle"
                className="fill-slate-300/80 font-mono text-[13px] font-bold uppercase tracking-[0.22em]"
                style={{ textShadow: "0 2px 10px rgba(2,6,23,0.9)" }}
              >
                {label.label}
              </text>
              <text
                x={label.x}
                y={label.y - 29}
                textAnchor="middle"
                className="fill-cyan-200/75 font-mono text-[10px] font-semibold uppercase tracking-[0.18em]"
                style={{ textShadow: "0 2px 8px rgba(2,6,23,0.9)" }}
              >
                +{label.bonus} bonus
              </text>
            </g>
          ))}
        </g>
        {orderedTerritories.map((t) => {
          const cell = snapshot.territoryState[t.id];
          const armies = cell?.armies ?? 0;
          const [cx, cy] = centroid(t.pathData);

          return (
            <g key={`${t.id}-body`}>
              <path
                d={t.pathData}
                fill={fillFor(t.id)}
                stroke={STROKE_DEFAULT}
                strokeWidth={1.6}
                className="pointer-events-none transition-opacity duration-75 ease-out"
                filter="url(#conqr-territory-depth)"
              />
              <text
                x={cx}
                y={cy - 6}
                textAnchor="middle"
                className="pointer-events-none fill-slate-200 text-[10px] font-semibold"
                style={{ textShadow: "0 1px 4px #000" }}
              >
                {t.name}
              </text>
              {armies > 0 && (
                <motion.circle
                  key={armies}
                  initial={{ scale: 0.85 }}
                  animate={{ scale: 1 }}
                  cx={cx}
                  cy={cy + 14}
                  r={14}
                  className="pointer-events-none fill-slate-950 stroke-cyan-500/50"
                  strokeWidth={1.5}
                />
              )}
              {armies > 0 && (
                <text
                  x={cx}
                  y={cy + 18}
                  textAnchor="middle"
                  className="pointer-events-none fill-cyan-200 font-mono text-[12px] font-bold"
                >
                  {armies}
                </text>
              )}
            </g>
          );
        })}
        {acceptableGreenIds.size > 0 && (
          <g className="pointer-events-none" aria-hidden>
            {[...acceptableGreenIds].map((id) => {
              const t = TERRITORY_BY_ID[id];
              if (!t) return null;
              const isFortifySource =
                snapshot.phase === "playing" &&
                snapshot.playing?.subPhase === "fortify" &&
                fortifyFromId === id;
              const focused = selectedTerritoryId === id || attackFromId === id || isFortifySource;
              const shouldPulse = !isFortifySource && prefersReducedMotion !== true;
              return (
                <motion.path
                  key={`acc-${id}`}
                  d={t.pathData}
                  fill={isFortifySource ? "rgba(52, 211, 153, 0.2)" : focused ? "rgba(52, 211, 153, 0.16)" : "rgba(52, 211, 153, 0.06)"}
                  stroke="rgba(52, 211, 153, 0.92)"
                  strokeWidth={isFortifySource ? 5.5 : focused ? 5 : 3.5}
                  strokeLinejoin="round"
                  strokeDasharray={focused ? undefined : "10 7"}
                  style={{
                    filter: isFortifySource
                      ? "drop-shadow(0 0 12px rgba(52, 211, 153, 0.86))"
                      : focused
                      ? "drop-shadow(0 0 10px rgba(52, 211, 153, 0.72))"
                      : "drop-shadow(0 0 7px rgba(52, 211, 153, 0.45))",
                  }}
                  animate={
                    !shouldPulse
                      ? undefined
                      : { strokeOpacity: focused ? [1, 0.7, 1] : [0.95, 0.55, 0.95] }
                  }
                  transition={
                    !shouldPulse
                      ? undefined
                      : { duration: focused ? 1.2 : 1.8, repeat: Infinity, ease: "easeInOut" }
                  }
                />
              );
            })}
          </g>
        )}
        {attackOpponentAdjacentIds.size > 0 && (
          <g className="pointer-events-none" aria-hidden>
            {[...attackOpponentAdjacentIds].map((id) => {
              const t = TERRITORY_BY_ID[id];
              if (!t) return null;
              return (
                <motion.path
                  key={`atk-adj-${id}`}
                  d={t.pathData}
                  fill="rgba(248, 113, 113, 0.1)"
                  stroke="rgba(248, 113, 113, 0.95)"
                  strokeWidth={4}
                  strokeLinejoin="round"
                  strokeDasharray="8 5"
                  style={{ filter: "drop-shadow(0 0 9px rgba(248, 113, 113, 0.58))" }}
                  animate={prefersReducedMotion ? undefined : { strokeOpacity: [1, 0.5, 1] }}
                  transition={prefersReducedMotion ? undefined : { duration: 1.25, repeat: Infinity, ease: "easeInOut" }}
                />
              );
            })}
          </g>
        )}
        {orderedTerritories.map((t) => {
          const [cx, cy] = centroid(t.pathData);
          const activate = (e: React.MouseEvent) => {
            e.stopPropagation();
            onTerritoryClick(t.id);
          };
          return (
            <g key={`${t.id}-hit`}>
              <circle
                data-territory-id={t.id}
                cx={cx}
                cy={cy}
                r={HIT_RADIUS}
                fill="transparent"
                stroke="none"
                className="cursor-pointer"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={activate}
              />
            </g>
          );
        })}
      </svg>
  );

  const mobileFillHeight = mobileHorizontalScroll && mobileFullscreen;
  const joinBottom = joinBottomWithPanel && mobileFillHeight;

  return (
    <div
      className={`relative w-full touch-manipulation select-none border bg-slate-950/80 shadow-[inset_0_0_60px_rgba(0,0,0,0.5)] ${
        mobileFillHeight
          ? joinBottom
            ? "flex h-full min-h-0 max-h-none flex-col rounded-t-2xl rounded-b-none"
            : "flex h-full min-h-0 max-h-none flex-col rounded-2xl"
          : "max-h-[min(88vh,900px)] rounded-2xl"
      } ${
        yourTurn
          ? "border-emerald-400/80 ring-2 ring-emerald-400/50 ring-offset-2 ring-offset-slate-950"
          : "border-white/10"
      }`}
    >
      <div
        className={
          mobileHorizontalScroll
            ? mobileFillHeight
              ? "min-h-0 flex-1 overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-gutter:stable]"
              : "overflow-x-auto overflow-y-hidden overscroll-x-contain [scrollbar-gutter:stable]"
            : "overflow-hidden"
        }
      >
        <div
          className={
            mobileHorizontalScroll
              ? mobileFillHeight
                ? "aspect-[1200/720] h-full w-auto max-h-full min-h-0 shrink-0"
                : "aspect-[1200/720] w-[1200px] max-w-none shrink-0"
              : "aspect-[1200/720] w-full"
          }
        >
          {mapShell}
        </div>
      </div>
      <div className="absolute top-2 left-2 z-30 max-w-[calc(100%-1rem)]">
        <RegionBonusInfoControl />
      </div>
      {!mobileHorizontalScroll && (
        <div className="absolute bottom-2 left-2 z-[25] max-w-[calc(100%-1rem)]">
          <SpinBonusCaptureHud snapshot={snapshot} myPlayerIndex={myPlayerIndex ?? null} />
        </div>
      )}
      <p className="pointer-events-none absolute bottom-2 right-2 max-w-[14rem] text-right font-mono text-xs text-slate-500 md:max-w-[12rem] md:text-[10px]">
        {yourTurn && mapHint ? (
          <span className="rounded-lg border border-emerald-400/25 bg-slate-950/80 px-2 py-1 text-emerald-200/95 shadow-md backdrop-blur-sm">
            {mapHint}
          </span>
        ) : yourTurn ? (
          <span className="text-emerald-300/95">Your turn: tap the map</span>
        ) : mobileHorizontalScroll ? (
          <span>Swipe sideways for the full board</span>
        ) : (
          <span>Fixed map: use controls below</span>
        )}
      </p>
    </div>
  );
}

function centroid(path: string): [number, number] {
  const nums = path.match(/[\d.]+/g)?.map(Number) ?? [600, 360];
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let i = 0; i + 1 < nums.length; i += 2) {
    sx += nums[i];
    sy += nums[i + 1];
    n += 1;
  }
  return n ? [sx / n, sy / n] : [600, 360];
}

"use client";

/**
 * Interactive SVG conquest map (react-simple-maps / raw SVG paths).
 *
 * Renders territories, continent underlays, army counts, selection / threat
 * highlights, adjacency arcs (including Alaska–Kamchatka wrap), and emote
 * bubbles. Supports pinch-zoom + pan on mobile. Does not own game rules —
 * parent passes snapshot + click handlers; acceptable targets are computed
 * upstream to match server validation.
 */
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
import type { ActiveEmote } from "@/lib/active-emotes";
import { CONTINENT_FILL, CONTINENT_STROKE, CONTINENT_UNDERLAY_LAYERS } from "@/lib/continent-underlay";
import { EMOTE_BY_ID } from "@/lib/emotes";
import { PLAYER_INK_COLORS, PLAYER_TERRITORY_FILLS, STROKE_DEFAULT, UNCLAIMED_FILL } from "@/lib/player-colors";
import type { RoomSnapshot } from "@/types/game-room";

const VB = { w: 1200, h: 720 };
const EMPTY_ADJ_IDS = new Set<string>();
/** Alaska–Kamchatka: draw as two segments off the left/right map edges (Pacific wrap), not a chord across the board. */
const PACIFIC_WRAP_TERRITORY_IDS = new Set(["alaska", "kamchatka"]);
const MAP_EDGE_PAD = 14;
/** Parchment-theme ink — feathered cartography stroke. */
const CROSS_LINK_STROKE = {
  stroke: "rgba(110, 60, 22, 0.65)",
  strokeWidth: 1.6,
  strokeDasharray: "5 7",
  strokeLinecap: "round" as const,
};
const INTRA_LINK_STROKE = {
  stroke: "rgba(110, 60, 22, 0.35)",
  strokeWidth: 1,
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
    1;
  const cur = playing.capturesTowardSpinBonus ?? 0;
  const need = Math.max(0, target - cur);

  return (
    <div
      className="parchment-surface pointer-events-none relative z-[25] flex min-h-12 min-w-[5.25rem] flex-col justify-center rounded-xl px-2.5 py-2 md:min-h-11 md:min-w-[4.75rem]"
      role="status"
      aria-label={
        need > 0
          ? `${need} more territor${need === 1 ? "y" : "ies"} to capture for spin bonus, progress ${cur} of ${target}`
          : "Spin bonus unlocked for next turn"
      }
    >
      <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-[color:var(--wax-red)] md:text-[8px]">
        Spin bonus
      </span>
      <div className="mt-0.5 flex items-baseline gap-1">
        <span className="font-mono text-xl font-bold tabular-nums text-[color:var(--ink-strong)] md:text-lg">
          {cur}/{target}
        </span>
        <span className="text-[10px] text-[color:var(--ink-faint)] md:text-[9px]">captures</span>
      </div>
      {need > 0 ? (
        <p className="mt-1 text-[10px] leading-tight text-[color:var(--ink-faint)] md:text-[9px]">
          <span className="font-mono font-semibold text-[color:var(--wax-red)]">{need}</span> more to unlock
        </p>
      ) : (
        <p className="mt-1 text-[10px] font-medium leading-snug text-[color:var(--wax-emerald)] md:text-[9px]">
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
        className="parchment-surface inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[color:var(--ink-strong)] transition hover:text-[color:var(--wax-red)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] md:h-11 md:w-11"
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
          "parchment-surface absolute left-0 top-full z-[60] mt-2 max-h-[min(70vh,24rem)] w-[min(17rem,calc(100vw-2rem))] overflow-y-auto rounded-xl px-2.5 py-2",
          "transition-all duration-150",
          !open && "max-md:hidden",
          "max-md:opacity-100",
          "md:pointer-events-none md:block md:-translate-y-1 md:opacity-0 md:invisible",
          "md:group-hover:pointer-events-auto md:group-hover:visible md:group-hover:translate-y-0 md:group-hover:opacity-100",
          open && "max-md:pointer-events-auto",
        ].join(" ")}
      >
        <p className="font-mono text-xs uppercase tracking-[0.22em] text-[color:var(--ink-faint)] md:text-[9px]">Region bonus</p>
        <p className="mt-0.5 text-xs leading-snug text-[color:var(--ink-faint)] md:text-[10px]">
          Tint matches the map. Hold all regions in a continent for +armies / turn.
        </p>
        <ul className="mt-2 flex flex-col gap-1">
          {CONTINENT_ID_ORDER.map((id) => (
            <li key={id} className="flex min-h-8 items-center gap-2 text-sm text-[color:var(--ink-strong)] md:min-h-[1.25rem] md:text-[11px]">
              <span
                className="h-3.5 w-3.5 shrink-0 rounded-sm"
                style={{
                  backgroundColor: CONTINENT_FILL[id],
                  boxShadow: `inset 0 0 0 1px ${CONTINENT_STROKE[id]}`,
                }}
              />
              <span className="min-w-0 flex-1 truncate leading-tight">{CONTINENT_DISPLAY_NAME[id]}</span>
              <span className="shrink-0 font-mono tabular-nums text-[color:var(--wax-red)]">+{CONTINENT_BONUS[id]}</span>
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
  /** Latest visible emote per playerIndex; renders a burst over their lead territory. */
  activeEmotes?: ReadonlyMap<number, ActiveEmote>;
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
  activeEmotes,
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

  /** Tactical danger borders (opt-in): my territories where an enemy neighbour out-stacks me by 2+. */
  const threatBorderIds = useMemo(() => {
    if (
      snapshot.gameRules?.showThreatIndicators !== true ||
      snapshot.phase !== "playing" ||
      myPlayerIndex === null
    ) {
      return EMPTY_ADJ_IDS;
    }
    const ts = snapshot.territoryState;
    const out = new Set<string>();
    for (const t of TERRITORIES) {
      if ((ts[t.id]?.ownerIndex ?? -1) !== myPlayerIndex) continue;
      const myArmies = ts[t.id]?.armies ?? 0;
      for (const adjId of t.adjacency) {
        const o = ts[adjId]?.ownerIndex ?? -1;
        if (o < 0 || o === myPlayerIndex) continue;
        const enemyArmies = ts[adjId]?.armies ?? 0;
        if (enemyArmies - myArmies >= 2) {
          out.add(t.id);
          break;
        }
      }
    }
    return out;
  }, [snapshot.gameRules?.showThreatIndicators, snapshot.phase, snapshot.territoryState, myPlayerIndex]);

  /**
   * Active attack arrow: either the just-resolved combat from snapshot.lastCombat
   * (animated arc, persists ~1.5s) or a faint hover preview when the active
   * player has picked their attacker.
   */
  const attackArrow = useMemo(() => {
    const lc = snapshot.lastCombat;
    if (lc && lc.fromTerritoryId !== lc.toTerritoryId) {
      const seat = lc.attackerPlayerIndex;
      const accent =
        typeof seat === "number"
          ? PLAYER_INK_COLORS[((seat % PLAYER_INK_COLORS.length) + PLAYER_INK_COLORS.length) % PLAYER_INK_COLORS.length]
          : "rgba(155, 28, 28, 0.95)";
      return {
        from: lc.fromTerritoryId,
        to: lc.toTerritoryId,
        accent,
        kind: "combat" as const,
        captured: Boolean(lc.captured),
        revision: snapshot.revision,
      };
    }
    if (
      snapshot.phase === "playing" &&
      snapshot.playing?.subPhase === "attack" &&
      attackFromId &&
      attackFromId !== selectedTerritoryId &&
      selectedTerritoryId
    ) {
      const targetOwner = snapshot.territoryState[selectedTerritoryId]?.ownerIndex ?? -1;
      if (targetOwner !== myPlayerIndex && selectedTerritoryId !== attackFromId) {
        return {
          from: attackFromId,
          to: selectedTerritoryId,
          accent: "rgba(155, 28, 28, 0.78)",
          kind: "preview" as const,
          captured: false,
          revision: snapshot.revision,
        };
      }
    }
    return null;
  }, [
    snapshot.lastCombat,
    snapshot.phase,
    snapshot.playing,
    snapshot.revision,
    snapshot.territoryState,
    attackFromId,
    selectedTerritoryId,
    myPlayerIndex,
  ]);

  /** Lead territory per player (highest army count) — used to anchor emote bursts. */
  const burstAnchors = useMemo(() => {
    if (!activeEmotes || activeEmotes.size === 0) return [] as Array<{ playerIndex: number; x: number; y: number; emote: ActiveEmote }>;
    const leaders = new Map<number, { tid: string; armies: number }>();
    for (const t of TERRITORIES) {
      const cell = snapshot.territoryState[t.id];
      if (!cell || cell.ownerIndex < 0) continue;
      const prev = leaders.get(cell.ownerIndex);
      if (!prev || cell.armies > prev.armies) {
        leaders.set(cell.ownerIndex, { tid: t.id, armies: cell.armies });
      }
    }
    const out: Array<{ playerIndex: number; x: number; y: number; emote: ActiveEmote }> = [];
    for (const [playerIndex, emote] of activeEmotes) {
      const lead = leaders.get(playerIndex);
      if (!lead) continue;
      const meta = TERRITORY_BY_ID[lead.tid];
      if (!meta) continue;
      const [x, y] = centroid(meta.pathData);
      out.push({ playerIndex, x, y, emote });
    }
    return out;
  }, [activeEmotes, snapshot.territoryState]);

  /** SVG hex r=24 → ~48px wide; screen hits need a larger slop (Risk board uses small tiles). */
  const HIT_RADIUS = 44;

  const mapShell = (
    <svg
      viewBox={`0 0 ${VB.w} ${VB.h}`}
      className="h-full w-full"
    >
        <defs>
          {/* Aged paper background — warm cream washed with two large blobs and fine fiber noise. */}
          <radialGradient id="conqr-paper-glow" cx="48%" cy="38%" r="78%">
            <stop offset="0%" stopColor="#f6ecca" />
            <stop offset="55%" stopColor="#ecdcb1" />
            <stop offset="100%" stopColor="#d3b87f" />
          </radialGradient>
          <filter id="conqr-paper-fiber" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="2" seed="7" stitchTiles="stitch" />
            <feColorMatrix
              values="0 0 0 0 0.45  0 0 0 0 0.30  0 0 0 0 0.12  0 0 0 0.08 0"
            />
            <feComposite in2="SourceGraphic" operator="in" />
          </filter>
          {/* Ink-bleed: shifts the original path slightly + blurs to give a hand-pressed wobble. */}
          <filter id="conqr-ink-bleed" x="-12%" y="-12%" width="124%" height="124%">
            <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="3" result="noise" />
            <feDisplacementMap in="SourceGraphic" in2="noise" scale="2.4" xChannelSelector="R" yChannelSelector="G" />
            <feGaussianBlur stdDeviation="0.5" />
          </filter>
          {/* Soft drop-shadow for territory bodies — warm umber instead of black. */}
          <filter id="conqr-territory-depth" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="2.5" stdDeviation="2.2" floodColor="rgba(70, 40, 12, 0.4)" />
          </filter>
          {/* Compass-rose path used as decoration in the southern ocean. */}
          <g id="conqr-compass-rose">
            <circle cx="0" cy="0" r="42" fill="none" stroke="rgba(110, 60, 22, 0.32)" strokeWidth="1.2" />
            <circle cx="0" cy="0" r="28" fill="none" stroke="rgba(110, 60, 22, 0.22)" strokeWidth="0.9" />
            {Array.from({ length: 8 }, (_, i) => {
              const a = (Math.PI / 4) * i;
              const x1 = Math.cos(a) * 6;
              const y1 = Math.sin(a) * 6;
              const x2 = Math.cos(a) * 38;
              const y2 = Math.sin(a) * 38;
              return (
                <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(110, 60, 22, 0.5)" strokeWidth={i % 2 === 0 ? 1.6 : 0.9} />
              );
            })}
            <polygon points="0,-42 4,-14 0,0 -4,-14" fill="rgba(110, 60, 22, 0.75)" />
            <text x="0" y="-46" textAnchor="middle" fontSize="9" fontFamily='"IM Fell English SC", Georgia, serif' fill="rgba(70, 40, 12, 0.85)">N</text>
          </g>
        </defs>
        {/* Parchment base */}
        <rect width={VB.w} height={VB.h} fill="url(#conqr-paper-glow)" />
        <rect width={VB.w} height={VB.h} fill="rgba(180, 130, 60, 0.12)" filter="url(#conqr-paper-fiber)" />
        {/* Subtle vignette */}
        <rect width={VB.w} height={VB.h} fill="rgba(120, 80, 30, 0)"
          style={{
            // box-shadow inside an SVG rect via a stroke ring approach: a hollow band.
          }}
        />
        <rect x="0" y="0" width={VB.w} height={VB.h} fill="none" stroke="rgba(80, 50, 20, 0.42)" strokeWidth="6" />
        {/* Cartouche corner ornaments */}
        <g className="pointer-events-none" aria-hidden opacity={0.85}>
          {[[28, 28], [VB.w - 28, 28], [28, VB.h - 28], [VB.w - 28, VB.h - 28]].map(([x, y], i) => (
            <g key={`cartouche-${i}`} transform={`translate(${x} ${y})`}>
              <path
                d="M -22 0 q 8 -14 22 -14 q 14 0 22 14 q -8 14 -22 14 q -14 0 -22 -14 Z"
                fill="rgba(110, 60, 22, 0.07)"
                stroke="rgba(110, 60, 22, 0.55)"
                strokeWidth={1.1}
              />
              <circle cx="0" cy="0" r="3" fill="rgba(110, 60, 22, 0.6)" />
            </g>
          ))}
        </g>
        {/* Compass rose */}
        <use href="#conqr-compass-rose" x={VB.w - 110} y={VB.h - 110} />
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
            <g key={`continent-label-${label.continentId}`} opacity={0.96}>
              <text
                x={label.x}
                y={label.y - 45}
                textAnchor="middle"
                fontFamily='"IM Fell English SC", "EB Garamond", Georgia, serif'
                className="text-[15px] font-bold uppercase tracking-[0.24em]"
                fill="rgba(40, 22, 10, 0.85)"
                style={{ textShadow: "0 1px 0 rgba(255, 246, 220, 0.55)" }}
              >
                {label.label}
              </text>
              <text
                x={label.x}
                y={label.y - 28}
                textAnchor="middle"
                fontFamily='"IM Fell English SC", Georgia, serif'
                className="text-[11px] font-semibold uppercase tracking-[0.2em]"
                fill="rgba(155, 28, 28, 0.85)"
                style={{ textShadow: "0 1px 0 rgba(255, 246, 220, 0.55)" }}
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
              {/* Faint outer ink halo to seat the territory on parchment. */}
              <path
                d={t.pathData}
                fill={fillFor(t.id)}
                stroke="rgba(50, 28, 12, 0.85)"
                strokeWidth={2.1}
                strokeLinejoin="round"
                className="pointer-events-none transition-opacity duration-75 ease-out"
                filter="url(#conqr-territory-depth)"
              />
              {/* Inner ink wobble: re-stroke with the ink-bleed filter for hand-drawn feel. */}
              <path
                d={t.pathData}
                fill="none"
                stroke={STROKE_DEFAULT}
                strokeWidth={1.1}
                strokeLinejoin="round"
                strokeDasharray="0.5 1.4"
                opacity={0.7}
                filter="url(#conqr-ink-bleed)"
                className="pointer-events-none"
              />
              <text
                x={cx}
                y={cy - 6}
                textAnchor="middle"
                fontFamily='"IM Fell English SC", Georgia, serif'
                className="pointer-events-none text-[10px] font-semibold"
                fill="rgba(40, 22, 10, 0.95)"
                style={{ textShadow: "0 1px 0 rgba(255, 246, 220, 0.7)" }}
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
                  fill="rgba(245, 232, 197, 0.95)"
                  stroke="rgba(70, 40, 12, 0.85)"
                  strokeWidth={1.5}
                  className="pointer-events-none"
                />
              )}
              {armies > 0 && (
                <text
                  x={cx}
                  y={cy + 18}
                  textAnchor="middle"
                  fontFamily='"IM Fell English SC", "EB Garamond", Georgia, serif'
                  className="pointer-events-none text-[12px] font-bold"
                  fill="rgba(40, 22, 10, 1)"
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
                  fill={isFortifySource ? "rgba(44, 107, 58, 0.28)" : focused ? "rgba(44, 107, 58, 0.22)" : "rgba(44, 107, 58, 0.1)"}
                  stroke="rgba(36, 90, 50, 0.95)"
                  strokeWidth={isFortifySource ? 5.5 : focused ? 5 : 3.5}
                  strokeLinejoin="round"
                  strokeDasharray={focused ? undefined : "10 7"}
                  style={{
                    filter: isFortifySource
                      ? "drop-shadow(0 0 12px rgba(44, 107, 58, 0.6))"
                      : focused
                      ? "drop-shadow(0 0 10px rgba(44, 107, 58, 0.5))"
                      : "drop-shadow(0 0 7px rgba(44, 107, 58, 0.35))",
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
                  fill="rgba(155, 28, 28, 0.18)"
                  stroke="rgba(155, 28, 28, 0.95)"
                  strokeWidth={4}
                  strokeLinejoin="round"
                  strokeDasharray="8 5"
                  style={{ filter: "drop-shadow(0 0 9px rgba(155, 28, 28, 0.5))" }}
                  animate={prefersReducedMotion ? undefined : { strokeOpacity: [1, 0.5, 1] }}
                  transition={prefersReducedMotion ? undefined : { duration: 1.25, repeat: Infinity, ease: "easeInOut" }}
                />
              );
            })}
          </g>
        )}
        {threatBorderIds.size > 0 && (
          <g className="pointer-events-none" aria-hidden>
            {[...threatBorderIds].map((id) => {
              const t = TERRITORY_BY_ID[id];
              if (!t) return null;
              return (
                <motion.path
                  key={`threat-${id}`}
                  d={t.pathData}
                  fill="none"
                  stroke="rgba(155, 28, 28, 0.6)"
                  strokeWidth={3.2}
                  strokeLinejoin="round"
                  strokeDasharray="3 5"
                  style={{ filter: "drop-shadow(0 0 6px rgba(155, 28, 28, 0.35))" }}
                  animate={prefersReducedMotion ? undefined : { strokeOpacity: [0.95, 0.45, 0.95] }}
                  transition={prefersReducedMotion ? undefined : { duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
                />
              );
            })}
          </g>
        )}
        {attackArrow && (
          <AttackArrow
            key={`arrow-${attackArrow.revision}-${attackArrow.from}-${attackArrow.to}-${attackArrow.kind}`}
            from={attackArrow.from}
            to={attackArrow.to}
            accent={attackArrow.accent}
            kind={attackArrow.kind}
            captured={attackArrow.captured}
            reducedMotion={prefersReducedMotion === true}
          />
        )}
        {burstAnchors.length > 0 && (
          <g className="pointer-events-none" aria-hidden>
            {burstAnchors.map(({ playerIndex, x, y, emote }) => (
              <MapEmoteBurst
                key={`burst-${playerIndex}-${emote.key}`}
                x={x}
                y={y}
                emoteId={emote.emoteId}
                playerIndex={playerIndex}
                reducedMotion={prefersReducedMotion === true}
              />
            ))}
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
      className={`relative w-full touch-manipulation select-none border bg-[color:var(--parchment-deep)] shadow-[inset_0_0_60px_rgba(110,70,30,0.35)] ${
        mobileFillHeight
          ? joinBottom
            ? "flex h-full min-h-0 max-h-none flex-col rounded-t-2xl rounded-b-none"
            : "flex h-full min-h-0 max-h-none flex-col rounded-2xl"
          : "max-h-[min(88vh,900px)] rounded-2xl"
      } ${
        yourTurn
          ? "border-[color:var(--wax-emerald)] ring-2 ring-[color:var(--wax-emerald)]/45 ring-offset-2 ring-offset-[color:var(--parchment-deep)]"
          : "border-[color:var(--paper-stroke)]"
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
      <p className="pointer-events-none absolute bottom-2 right-2 max-w-[14rem] text-right font-mono text-xs text-[color:var(--ink-faint)] md:max-w-[12rem] md:text-[10px]">
        {yourTurn && mapHint ? (
          <span className="parchment-surface rounded-lg px-2 py-1 text-[color:var(--wax-emerald)] shadow-md">
            {mapHint}
          </span>
        ) : yourTurn ? (
          <span className="text-[color:var(--wax-emerald)]">Your turn: tap the map</span>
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

/** Quadratic arc from a→b with a constant curvature offset perpendicular to the chord. */
function arcPath(ax: number, ay: number, bx: number, by: number, curvature = 0.22): string {
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const dx = bx - ax;
  const dy = by - ay;
  const nx = -dy;
  const ny = dx;
  const len = Math.hypot(nx, ny) || 1;
  const cx = mx + (nx / len) * Math.hypot(dx, dy) * curvature;
  const cy = my + (ny / len) * Math.hypot(dx, dy) * curvature;
  return `M ${ax.toFixed(1)} ${ay.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
}

/**
 * Animated parchment arrow drawn between two territories. Handles the Pacific
 * wrap for the Alaska↔Kamchatka chord by drawing two short arcs to the map
 * edges, mirroring how adjacency links render.
 */
function AttackArrow({
  from,
  to,
  accent,
  kind,
  captured,
  reducedMotion,
}: {
  from: string;
  to: string;
  accent: string;
  kind: "combat" | "preview";
  captured: boolean;
  reducedMotion: boolean;
}) {
  const tFrom = TERRITORY_BY_ID[from];
  const tTo = TERRITORY_BY_ID[to];
  if (!tFrom || !tTo) return null;
  const [fx, fy] = centroid(tFrom.pathData);
  const [tx, ty] = centroid(tTo.pathData);
  const isWrap =
    PACIFIC_WRAP_TERRITORY_IDS.has(from) && PACIFIC_WRAP_TERRITORY_IDS.has(to);
  const baseWidth = kind === "preview" ? 2.8 : 4;
  const dur = reducedMotion ? 0.001 : 0.7;
  const lifetime = reducedMotion ? 0.5 : kind === "preview" ? 1.5 : 1.6;

  /** Two-arc path for the Pacific wrap; otherwise single arc. */
  if (isWrap) {
    const leftArc = arcPath(fx, fy, MAP_EDGE_PAD, fy, 0.15);
    const rightArc = arcPath(VB.w - MAP_EDGE_PAD, ty, tx, ty, 0.15);
    return (
      <motion.g
        className="pointer-events-none"
        aria-hidden
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 1, 1, 0] }}
        transition={{ duration: lifetime, ease: "easeOut", times: [0, 0.2, 0.7, 1] }}
      >
        <motion.path
          d={leftArc}
          stroke={accent}
          strokeWidth={baseWidth}
          fill="none"
          strokeLinecap="round"
          initial={reducedMotion ? undefined : { pathLength: 0 }}
          animate={reducedMotion ? undefined : { pathLength: 1 }}
          transition={reducedMotion ? undefined : { duration: dur, ease: "easeOut" }}
          style={{ filter: "drop-shadow(0 0 6px rgba(155, 28, 28, 0.35))" }}
        />
        <motion.path
          d={rightArc}
          stroke={accent}
          strokeWidth={baseWidth}
          fill="none"
          strokeLinecap="round"
          initial={reducedMotion ? undefined : { pathLength: 0 }}
          animate={reducedMotion ? undefined : { pathLength: 1 }}
          transition={reducedMotion ? undefined : { duration: dur, ease: "easeOut", delay: dur * 0.45 }}
          style={{ filter: "drop-shadow(0 0 6px rgba(155, 28, 28, 0.35))" }}
        />
        <ArrowHead x={tx} y={ty} angleDeg={0} color={accent} captured={captured} />
      </motion.g>
    );
  }

  const d = arcPath(fx, fy, tx, ty, 0.22);
  /** Pre-compute the angle at the destination by sampling the arc near its end. */
  const cx = (fx + tx) / 2 + (-(ty - fy) / Math.hypot(tx - fx, ty - fy) || 0) * Math.hypot(tx - fx, ty - fy) * 0.22;
  const cy = (fy + ty) / 2 + ((tx - fx) / Math.hypot(tx - fx, ty - fy) || 0) * Math.hypot(tx - fx, ty - fy) * 0.22;
  const angleDeg = (Math.atan2(ty - cy, tx - cx) * 180) / Math.PI;

  return (
    <motion.g
      className="pointer-events-none"
      aria-hidden
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 1, 1, 0] }}
      transition={{ duration: lifetime, ease: "easeOut", times: [0, 0.18, 0.72, 1] }}
    >
      {/* Feathered ink halo */}
      <motion.path
        d={d}
        stroke={accent}
        strokeWidth={baseWidth + 4}
        fill="none"
        strokeLinecap="round"
        opacity={0.15}
        initial={reducedMotion ? undefined : { pathLength: 0 }}
        animate={reducedMotion ? undefined : { pathLength: 1 }}
        transition={reducedMotion ? undefined : { duration: dur, ease: "easeOut" }}
      />
      <motion.path
        d={d}
        stroke={accent}
        strokeWidth={baseWidth}
        fill="none"
        strokeLinecap="round"
        strokeDasharray={kind === "preview" ? "7 6" : undefined}
        initial={reducedMotion ? undefined : { pathLength: 0 }}
        animate={reducedMotion ? undefined : { pathLength: 1 }}
        transition={reducedMotion ? undefined : { duration: dur, ease: "easeOut" }}
        style={{ filter: "drop-shadow(0 0 6px rgba(155, 28, 28, 0.35))" }}
      />
      <ArrowHead x={tx} y={ty} angleDeg={angleDeg} color={accent} captured={captured} />
    </motion.g>
  );
}

function ArrowHead({
  x,
  y,
  angleDeg,
  color,
  captured,
}: {
  x: number;
  y: number;
  angleDeg: number;
  color: string;
  captured: boolean;
}) {
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angleDeg.toFixed(1)})`}>
      <path
        d="M -10 -7 L 0 0 L -10 7 Z"
        fill={color}
        stroke={color}
        strokeLinejoin="round"
        strokeWidth={1.5}
      />
      {captured && (
        <circle cx={-14} cy={0} r={3.2} fill="rgba(245, 232, 197, 0.95)" stroke={color} strokeWidth={1.5} />
      )}
    </g>
  );
}

function MapEmoteBurst({
  x,
  y,
  emoteId,
  playerIndex,
  reducedMotion,
}: {
  x: number;
  y: number;
  emoteId: ActiveEmote["emoteId"];
  playerIndex: number;
  reducedMotion: boolean;
}) {
  const def = EMOTE_BY_ID[emoteId];
  if (!def) return null;
  const ink =
    PLAYER_INK_COLORS[((playerIndex % PLAYER_INK_COLORS.length) + PLAYER_INK_COLORS.length) % PLAYER_INK_COLORS.length] ??
    "#1a1006";
  return (
    <motion.g
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
      animate={
        reducedMotion
          ? { opacity: [0, 1, 1, 0] }
          : { opacity: [0, 1, 1, 0], scale: [0.6, 1.1, 1, 0.95], y: [0, -8, -10, -14] }
      }
      transition={{ duration: reducedMotion ? 0.4 : 1.6, ease: "easeOut", times: [0, 0.2, 0.7, 1] }}
      style={{ transformBox: "fill-box", transformOrigin: "center" }}
    >
      <g transform={`translate(${x.toFixed(1)} ${(y - 28).toFixed(1)})`}>
        <circle
          cx={0}
          cy={0}
          r={20}
          fill="rgba(245, 232, 197, 0.95)"
          stroke={ink}
          strokeWidth={1.6}
          filter="url(#conqr-territory-depth)"
        />
        <svg x={-14} y={-14} width={28} height={28} viewBox="0 0 64 64" style={{ color: ink }}>
          {def.paths}
        </svg>
      </g>
    </motion.g>
  );
}

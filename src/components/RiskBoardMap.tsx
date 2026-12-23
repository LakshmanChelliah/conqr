"use client";

/**
 * Interactive SVG board: painted wooden tiles on felt with army stacks.
 *
 * Shows ownership, army counts, legal picks, attack odds, and plays every move.
 * Does not own game rules: the parent passes the position to show, the legal
 * picks (computed to match server validation), and a click handler.
 *
 * On phones the board is larger than the screen, so it scrolls in both
 * directions, pinches, follows the action, and can shrink to an overview.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Maximize2, Minimize2 } from "lucide-react";
import {
  ArmyStack,
  BACK_TO_FRONT,
  BOARD_VIEW,
  BOARD_VIEW_BOX,
  BoardSea,
  BoardTiles,
  LiftedTile,
  anchor,
  stackHeight,
} from "@/components/board-art";
import { BoardEffects } from "@/components/board-effects";
import { BOARD_SHAPES } from "@/data/board-shapes";
import { CONTINENT_BONUS, CONTINENT_DISPLAY_NAME, TERRITORIES, TERRITORY_BY_ID, type ContinentId } from "@/data/risk-board";
import type { MoveBatch } from "@/hooks/use-board-playback";
import type { ActiveEmote } from "@/lib/active-emotes";
import { formatCaptureOdds } from "@/lib/capture-odds";
import { EMOTE_BY_ID } from "@/lib/emotes";
import { colorForPlayer } from "@/lib/player-colors";
import type { PlayerPublic, TerritoryPublicState } from "@/types/game-room";

/** Radius of the tap circle; every pair of stacks is at least twice this apart. */
const HIT_RADIUS = 22;

/** When most of the board is a legal pick, outlining all of it says nothing. */
const MAX_OUTLINED = 24;

/** Open water near each continent. */
const CONTINENT_LABEL_AT: Record<ContinentId, [number, number]> = {
  north_america: [70, 262],
  south_america: [212, 470],
  europe: [600, 58],
  africa: [470, 505],
  asia: [1130, 60],
  australia: [905, 540],
};

type Props = {
  players: readonly PlayerPublic[];
  territoryState: TerritoryPublicState;
  myPlayerIndex: number | null;
  /** Regions the player may act on now. */
  legalIds: ReadonlySet<string>;
  /** The region armies leave from. */
  sourceId: string | null;
  /** The region armies are going to. */
  targetId: string | null;
  /** Regions that can be attacked from `sourceId`. */
  attackTargetIds: ReadonlySet<string>;
  /** Own regions that are badly outnumbered by a neighbour. */
  threatenedIds: ReadonlySet<string>;
  batches: readonly MoveBatch[];
  /** Regions to bring into view on a phone when they change. */
  focusIds: readonly string[];
  mobile: boolean;
  activeEmotes?: ReadonlyMap<number, ActiveEmote>;
  onTerritoryClick: (territoryId: string) => void;
};

function regionLabel(id: string, ts: TerritoryPublicState, players: readonly PlayerPublic[], me: number | null) {
  const cell = ts[id];
  const owner = cell && cell.ownerIndex >= 0 ? players[cell.ownerIndex] : undefined;
  if (!cell || !owner) return "Unclaimed";
  const who = owner.playerIndex === me ? "You" : owner.displayName.trim() || `Player ${owner.playerIndex + 1}`;
  return `${who}, ${cell.armies} ${cell.armies === 1 ? "army" : "armies"}`;
}

function RegionTag({ id, detail }: { id: string; detail: string }) {
  const [x, y] = anchor(id);
  const name = TERRITORY_BY_ID[id]!.name;
  const w = Math.max(name.length * 9.6, detail.length * 7.6) + 30;
  const left = Math.min(Math.max(x - w / 2, BOARD_VIEW.x + 6), BOARD_VIEW.x + BOARD_VIEW.w - w - 6);
  const above = y - 92 > BOARD_VIEW.y;
  const top = above ? y - 88 : y + 30;
  return (
    <g transform={`translate(${left} ${top})`}>
      <rect y={4} width={w} height={50} rx={12} fill="#d3bf93" />
      <rect width={w} height={50} rx={12} fill="#fff8e8" />
      <text x={w / 2} y={21} textAnchor="middle" fontSize={18} fill="#2a1a08" className="font-display">
        {name}
      </text>
      <text x={w / 2} y={39} textAnchor="middle" fontSize={14} fontWeight={700} fill="#6b5230">
        {detail}
      </text>
    </g>
  );
}

function OddsTag({ id, text, picked }: { id: string; text: string; picked: boolean }) {
  const [x, y] = anchor(id);
  const w = text.length * 9 + 16;
  return (
    <g transform={`translate(${x} ${y + 15})`}>
      <rect x={-w / 2} y={2.5} width={w} height={22} rx={8} fill={picked ? "#8f2212" : "#d3bf93"} />
      <rect x={-w / 2} width={w} height={22} rx={8} fill={picked ? "#cf3a21" : "#fff8e8"} />
      <text y={16.5} textAnchor="middle" fontSize={15.5} fill={picked ? "#fff" : "#2a1a08"} className="font-display">
        {text}
      </text>
    </g>
  );
}

export function RiskBoardMap({
  players,
  territoryState,
  myPlayerIndex,
  legalIds,
  sourceId,
  targetId,
  attackTargetIds,
  threatenedIds,
  batches,
  focusIds,
  mobile,
  activeEmotes,
  onTerritoryClick,
}: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const reduced = useReducedMotion() === true;
  const [hovered, setHovered] = useState<string | null>(null);

  const colorOfOwner = useCallback((i: number) => colorForPlayer(players, i), [players]);
  const colorOf = useCallback(
    (id: string) => colorForPlayer(players, territoryState[id]?.ownerIndex ?? -1),
    [players, territoryState]
  );

  const canPick = (id: string) => legalIds.has(id) || attackTargetIds.has(id);
  const lifted = [...new Set([sourceId, targetId, hovered && canPick(hovered) ? hovered : null])].filter(
    (id): id is string => id !== null
  );
  /** The panel already names the picked region, and a tag there would cover its neighbours' odds. */
  const tagged = hovered === sourceId ? null : hovered;

  /** Emotes pop up over each sender's biggest stack. */
  const bursts = useMemo(() => {
    if (!activeEmotes || activeEmotes.size === 0) return [];
    return [...activeEmotes].flatMap(([playerIndex, emote]) => {
      let best: string | null = null;
      for (const t of TERRITORIES) {
        const cell = territoryState[t.id];
        if (cell?.ownerIndex !== playerIndex) continue;
        if (!best || cell.armies > territoryState[best]!.armies) best = t.id;
      }
      return best ? [{ playerIndex, emote, at: best }] : [];
    });
  }, [activeEmotes, territoryState]);

  const svg = (
    <svg viewBox={BOARD_VIEW_BOX} className="block h-full w-full overflow-visible" role="group" aria-label="World map">
      <BoardSea idPrefix={uid} />
      <g aria-hidden className="pointer-events-none" textAnchor="middle" fill="var(--felt-ink)">
        {(Object.keys(CONTINENT_LABEL_AT) as ContinentId[]).map((id) => {
          const [x, y] = CONTINENT_LABEL_AT[id];
          return (
            <g key={id} transform={`translate(${x} ${y})`} stroke="var(--felt)" strokeWidth={5} paintOrder="stroke" strokeLinejoin="round">
              <text fontSize={20} className="font-display">
                {CONTINENT_DISPLAY_NAME[id]}
              </text>
              <text y={19} fontSize={15} fontWeight={800}>
                +{CONTINENT_BONUS[id]} a turn
              </text>
            </g>
          );
        })}
      </g>
      <BoardTiles colorOf={colorOf} />

      <g className="pointer-events-none" aria-hidden fill="none" strokeLinejoin="round">
        {[...threatenedIds].map((id) => (
          <path key={`danger-${id}`} d={BOARD_SHAPES[id]!.d} stroke="#2b1a08" strokeWidth={5} strokeDasharray="3 7" />
        ))}
        {(legalIds.size > MAX_OUTLINED ? [] : [...legalIds])
          .filter((id) => id !== sourceId && !attackTargetIds.has(id))
          .map((id) => (
            <g key={`legal-${id}`}>
              <path d={BOARD_SHAPES[id]!.d} stroke="#2b1a08" strokeOpacity={0.5} strokeWidth={6} />
              <path d={BOARD_SHAPES[id]!.d} stroke="#fff" strokeWidth={3.4} className="board-legal" />
            </g>
          ))}
        {[...attackTargetIds].map((id) => (
          <g key={`target-${id}`}>
            <path d={BOARD_SHAPES[id]!.d} stroke="#2b1a08" strokeWidth={6} />
            <path d={BOARD_SHAPES[id]!.d} stroke="#fff" strokeWidth={3.6} strokeDasharray="15 11" className="board-target" />
          </g>
        ))}
      </g>

      <g className="pointer-events-none" aria-hidden>
        {lifted.map((id) => (
          <motion.g key={id} initial={reduced ? false : { y: 7 }} animate={{ y: 0 }} transition={{ duration: 0.12 }}>
            <LiftedTile id={id} color={colorOf(id)} />
          </motion.g>
        ))}
      </g>

      <g className="pointer-events-none" aria-hidden textAnchor="middle" fontSize={12.5} fontWeight={800}>
        {TERRITORIES.map((t) => {
          const s = BOARD_SHAPES[t.id]!;
          if (t.name.length * 6.4 > s.r * 2.5) return null;
          return (
            <text key={t.id} x={s.cx} y={s.cy + ((territoryState[t.id]?.armies ?? 0) > 0 ? 24 : 5) - (lifted.includes(t.id) ? 7 : 0)} fill={colorOf(t.id).ink}>
              {attackTargetIds.has(t.id) ? "" : t.name}
            </text>
          );
        })}
      </g>

      <g className="pointer-events-none" aria-hidden>
        {BACK_TO_FRONT.map((id) => {
          const cell = territoryState[id];
          if (!cell || cell.armies < 1) return null;
          const [x, y] = anchor(id);
          return (
            <g key={id} transform={`translate(${x} ${y + 3 - (lifted.includes(id) ? 7 : 0)})`}>
              <motion.g
                key={cell.armies}
                initial={reduced ? false : { scale: 1.28 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 520, damping: 18 }}
              >
                <ArmyStack armies={cell.armies} color={colorOf(id)} />
              </motion.g>
            </g>
          );
        })}
      </g>

      {!reduced && <BoardEffects batches={batches} colorOf={colorOfOwner} />}

      <g className="pointer-events-none" aria-hidden>
        {sourceId &&
          [...attackTargetIds].map((id) => (
            <OddsTag
              key={id}
              id={id}
              picked={id === targetId}
              text={formatCaptureOdds(territoryState[sourceId]?.armies ?? 0, territoryState[id]?.armies ?? 0)}
            />
          ))}
        {bursts.map(({ playerIndex, emote, at }) => {
          const [x, y] = anchor(at);
          return (
            <motion.g
              key={`${playerIndex}-${emote.key}`}
              initial={reduced ? { x, y: y - 66 } : { x, y: y - 40, scale: 0 }}
              animate={reduced ? { x, y: y - 66 } : { x, y: y - 66, scale: [0, 1.2, 1] }}
              transition={{ duration: 0.4 }}
            >
              <circle cy={4} r={27} fill={colorOfOwner(playerIndex).edge} />
              <circle r={27} fill="#fff8e8" />
              <svg x={-20} y={-20} width={40} height={40} viewBox="0 0 64 64" color="#2a1a08">
                {EMOTE_BY_ID[emote.emoteId]?.paths}
              </svg>
            </motion.g>
          );
        })}
      </g>

      <g>
        {BACK_TO_FRONT.map((id) => {
          const [x, y] = anchor(id);
          const pickable = canPick(id) || id === sourceId;
          const pick = () => onTerritoryClick(id);
          return (
            <g
              key={id}
              role="button"
              tabIndex={pickable ? 0 : -1}
              aria-disabled={!pickable}
              aria-label={`${TERRITORY_BY_ID[id]!.name}. ${regionLabel(id, territoryState, players, myPlayerIndex)}`}
              className={`outline-none ${pickable ? "cursor-pointer" : "cursor-default"}`}
              onClick={pick}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                pick();
              }}
              onPointerEnter={(e) => {
                if (e.pointerType === "mouse") setHovered(id);
              }}
              onPointerLeave={() => setHovered((h) => (h === id ? null : h))}
              onFocus={(e) => {
                if (e.currentTarget.matches(":focus-visible")) setHovered(id);
              }}
              onBlur={() => setHovered((h) => (h === id ? null : h))}
            >
              <path d={BOARD_SHAPES[id]!.d} fill="transparent" />
              <circle data-territory-id={id} cx={x} cy={y - stackHeight(territoryState[id]?.armies ?? 0) * 2} r={HIT_RADIUS} fill="transparent" />
            </g>
          );
        })}
      </g>

      {tagged && (
        <g className="pointer-events-none" aria-hidden>
          <RegionTag id={tagged} detail={regionLabel(tagged, territoryState, players, myPlayerIndex)} />
        </g>
      )}
    </svg>
  );

  if (!mobile) {
    return (
      <div className="mx-auto w-full select-none" style={{ aspectRatio: `${BOARD_VIEW.w} / ${BOARD_VIEW.h}` }}>
        {svg}
      </div>
    );
  }
  return (
    <PannableBoard focusIds={focusIds} reduced={reduced}>
      {svg}
    </PannableBoard>
  );
}

const MAX_ZOOM = 2.2;

/** Phone viewport: native two-way scrolling, pinch to zoom, and an overview button. */
function PannableBoard({
  children,
  focusIds,
  reduced,
}: {
  children: React.ReactNode;
  focusIds: readonly string[];
  reduced: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  /** Screen pixels per board unit; null until the player pinches, then their choice sticks. */
  const [zoom, setZoom] = useState<number | null>(null);
  const [overview, setOverview] = useState(false);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fit = size.w > 0 ? Math.min(size.w / BOARD_VIEW.w, size.h / BOARD_VIEW.h) : 0.3;
  // At 1:1 every tap circle is 44px across, the smallest comfortable thumb target.
  const close = Math.max(1, size.h / BOARD_VIEW.h);
  const scale = overview ? fit : (zoom ?? close);

  const centerOn = useCallback(
    (ids: readonly string[], atScale: number, smooth: boolean) => {
      const el = box.current;
      if (!el || ids.length === 0) return;
      const pts = ids.map(anchor);
      const cx = (Math.min(...pts.map((p) => p[0])) + Math.max(...pts.map((p) => p[0]))) / 2 - BOARD_VIEW.x;
      const cy = (Math.min(...pts.map((p) => p[1])) + Math.max(...pts.map((p) => p[1]))) / 2 - BOARD_VIEW.y;
      el.scrollTo({
        left: cx * atScale - el.clientWidth / 2,
        top: cy * atScale - el.clientHeight / 2,
        behavior: smooth ? "smooth" : "auto",
      });
    },
    []
  );

  const focusKey = focusIds.join(",");
  const ready = size.w > 0;
  /** Open on the middle of the world rather than an empty corner of the table. */
  const opened = useRef(false);
  useEffect(() => {
    if (!ready || opened.current) return;
    opened.current = true;
    centerOn(["north_africa"], scale, false);
  }, [ready, centerOn, scale]);
  useEffect(() => {
    const el = box.current;
    if (!ready || !el || overview || focusKey === "") return;
    const ids = focusKey.split(",");
    // Alaska and Kamchatka sit at opposite edges: follow the far end only.
    const wide = ids.length > 1 && Math.abs(anchor(ids[0]!)[0] - anchor(ids[1]!)[0]) * scale > el.clientWidth - 80;
    const show = wide ? [ids[ids.length - 1]!] : ids;
    const margin = 44;
    const visible = show.every((id) => {
      const [x, y] = anchor(id);
      const sx = (x - BOARD_VIEW.x) * scale - el.scrollLeft;
      const sy = (y - BOARD_VIEW.y) * scale - el.scrollTop;
      return sx > margin && sx < el.clientWidth - margin && sy > margin && sy < el.clientHeight - margin;
    });
    if (!visible) centerOn(show, scale, !reduced);
  }, [focusKey, ready, overview, scale, centerOn, reduced]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let start: { gap: number; scale: number } | null = null;
    const gap = (t: TouchList) => Math.hypot(t[0]!.clientX - t[1]!.clientX, t[0]!.clientY - t[1]!.clientY);
    const onStart = (e: TouchEvent) => {
      if (e.touches.length === 2) start = { gap: gap(e.touches), scale };
    };
    const onMove = (e: TouchEvent) => {
      if (!start || e.touches.length !== 2) return;
      e.preventDefault();
      const next = Math.min(MAX_ZOOM, Math.max(fit, (start.scale * gap(e.touches)) / start.gap));
      const r = el.getBoundingClientRect();
      const mx = (e.touches[0]!.clientX + e.touches[1]!.clientX) / 2 - r.left;
      const my = (e.touches[0]!.clientY + e.touches[1]!.clientY) / 2 - r.top;
      const bx = (el.scrollLeft + mx) / el.scrollWidth;
      const by = (el.scrollTop + my) / el.scrollHeight;
      setOverview(false);
      setZoom(next);
      requestAnimationFrame(() => {
        el.scrollLeft = bx * el.scrollWidth - mx;
        el.scrollTop = by * el.scrollHeight - my;
      });
    };
    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) start = null;
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", onEnd);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", onEnd);
    };
  }, [fit, scale]);

  /** Tiles are too small to hit in the overview, so a tap there zooms in instead. */
  const zoomToTap = (e: React.MouseEvent) => {
    if (!overview) return;
    e.stopPropagation();
    const el = box.current!;
    const r = el.firstElementChild!.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    const next = zoom ?? close;
    setOverview(false);
    requestAnimationFrame(() =>
      el.scrollTo({
        left: px * BOARD_VIEW.w * next - el.clientWidth / 2,
        top: py * BOARD_VIEW.h * next - el.clientHeight / 2,
      })
    );
  };

  return (
    <div className="relative h-full w-full select-none">
      <div
        ref={box}
        onClickCapture={zoomToTap}
        className="flex h-full w-full touch-pan-x touch-pan-y overflow-auto overscroll-contain [scrollbar-width:none]"
      >
        <div className="m-auto shrink-0" style={{ width: BOARD_VIEW.w * scale, height: BOARD_VIEW.h * scale }}>
          {children}
        </div>
      </div>
      <button
        type="button"
        onClick={() => setOverview((v) => !v)}
        className="btn btn-icon absolute right-3 top-3"
        aria-label={overview ? "Zoom in on the map" : "Show the whole map"}
      >
        {overview ? <Maximize2 className="h-5 w-5" aria-hidden /> : <Minimize2 className="h-5 w-5" aria-hidden />}
      </button>
    </div>
  );
}

"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Activity } from "lucide-react";
import { useMemo } from "react";
import { TERRITORY_BY_ID } from "@/data/risk-board";
import { PLAYER_INK_COLORS } from "@/lib/player-colors";
import type { RoomSnapshot } from "@/types/game-room";

type Props = {
  snapshot: RoomSnapshot;
  myPlayerIndex: number | null;
  /** Tightens spacing for the mobile dock. */
  compact?: boolean;
};

type RibbonEntry = {
  key: string;
  kind: "combat" | "turn" | "phase" | "spin";
  text: React.ReactNode;
  accent: string;
};

function playerLabel(snapshot: RoomSnapshot, idx: number | undefined): string {
  if (typeof idx !== "number") return "Someone";
  const p = snapshot.players[idx];
  return p?.displayName?.trim() || `Player ${idx + 1}`;
}

function colorForPlayer(idx: number | undefined): string {
  if (typeof idx !== "number") return "var(--ink-strong)";
  return PLAYER_INK_COLORS[((idx % PLAYER_INK_COLORS.length) + PLAYER_INK_COLORS.length) % PLAYER_INK_COLORS.length] ?? "var(--ink-strong)";
}

function describeLastCombat(snapshot: RoomSnapshot, myPlayerIndex: number | null): RibbonEntry | null {
  const lc = snapshot.lastCombat;
  if (!lc) return null;
  if (lc.attackerRolls.length === 0 && !lc.captured) return null;
  const atkLabel = playerLabel(snapshot, lc.attackerPlayerIndex);
  const defLabel = playerLabel(snapshot, lc.defenderPlayerIndex);
  const fromName = TERRITORY_BY_ID[lc.fromTerritoryId]?.name ?? lc.fromTerritoryId;
  const toName = TERRITORY_BY_ID[lc.toTerritoryId]?.name ?? lc.toTerritoryId;
  const accent = colorForPlayer(lc.attackerPlayerIndex);

  let text: React.ReactNode;
  if (lc.captured) {
    const youDid = lc.attackerPlayerIndex === myPlayerIndex;
    text = (
      <>
        <span style={{ color: accent }} className="font-semibold">
          {youDid ? "You" : atkLabel}
        </span>{" "}
        captured <span className="font-semibold text-[color:var(--ink-strong)]">{toName}</span> from{" "}
        <span style={{ color: colorForPlayer(lc.defenderPlayerIndex) }}>{defLabel}</span>.
      </>
    );
  } else if (lc.attackerRolls.length > 0) {
    text = (
      <>
        <span style={{ color: accent }} className="font-semibold">
          {atkLabel}
        </span>{" "}
        <span className="text-[color:var(--ink-faint)]">attacked</span>{" "}
        <span style={{ color: colorForPlayer(lc.defenderPlayerIndex) }} className="font-semibold">
          {defLabel}
        </span>{" "}
        ({fromName} → {toName}): atk loss{" "}
        <span className="font-mono">{lc.attackerLoss ?? 0}</span>, def loss{" "}
        <span className="font-mono">{lc.defenderLoss ?? 0}</span>.
      </>
    );
  } else {
    text = (
      <>
        <span style={{ color: accent }} className="font-semibold">
          {atkLabel}
        </span>{" "}
        claimed <span className="font-semibold text-[color:var(--ink-strong)]">{toName}</span>.
      </>
    );
  }
  return {
    key: `lc:${snapshot.revision}:${lc.fromTerritoryId}:${lc.toTerritoryId}:${lc.attackerLoss ?? 0}:${lc.defenderLoss ?? 0}:${String(lc.captured)}`,
    kind: "combat",
    text,
    accent,
  };
}

function describeTurn(snapshot: RoomSnapshot, myPlayerIndex: number | null): RibbonEntry | null {
  if (snapshot.phase === "playing" && snapshot.playing) {
    const idx = snapshot.playing.activePlayerIndex;
    const label = playerLabel(snapshot, idx);
    const sub = snapshot.playing.subPhase;
    const accent = colorForPlayer(idx);
    const me = idx === myPlayerIndex;
    return {
      key: `turn:${snapshot.revision}:${idx}:${sub}`,
      kind: "turn",
      accent,
      text: (
        <>
          <span style={{ color: accent }} className="font-semibold">
            {me ? "Your turn" : `${label}'s turn`}
          </span>{" "}
          <span className="text-[color:var(--ink-faint)]">· {sub}</span>
        </>
      ),
    };
  }
  if ((snapshot.phase === "setupClaim" || snapshot.phase === "setupDeploy") && snapshot.setup) {
    const idx = snapshot.setup.activePlayerIndex;
    const label = playerLabel(snapshot, idx);
    const accent = colorForPlayer(idx);
    const me = idx === myPlayerIndex;
    return {
      key: `setup:${snapshot.revision}:${idx}:${snapshot.phase}`,
      kind: "phase",
      accent,
      text: (
        <>
          <span style={{ color: accent }} className="font-semibold">
            {me ? "Your move" : `${label} is placing`}
          </span>{" "}
          <span className="text-[color:var(--ink-faint)]">· {snapshot.phase === "setupClaim" ? "claiming" : "deploying"}</span>
        </>
      ),
    };
  }
  return null;
}

/**
 * Short single-line ticker that summarises whatever just happened — either the
 * latest combat (if any) or the active turn. Renders nothing during the lobby
 * or after the match ends so the chrome stays quiet.
 */
export function LastActionRibbon({ snapshot, myPlayerIndex, compact = false }: Props) {
  const prefersReducedMotion = useReducedMotion();
  const combat = useMemo(() => describeLastCombat(snapshot, myPlayerIndex), [snapshot, myPlayerIndex]);
  const turn = useMemo(() => describeTurn(snapshot, myPlayerIndex), [snapshot, myPlayerIndex]);
  const entry: RibbonEntry | null = combat ?? turn;

  if (snapshot.phase === "lobby" || snapshot.phase === "ended") return null;
  if (!entry) return null;

  return (
    <div
      className={`parchment-inset-card flex items-center gap-2 rounded-xl ${
        compact ? "px-2.5 py-1.5" : "px-3 py-2"
      }`}
      role="status"
      aria-live="polite"
    >
      <Activity className="h-3.5 w-3.5 shrink-0 text-[color:var(--wax-gold)]" aria-hidden />
      <div className="relative min-w-0 flex-1 overflow-hidden">
        <AnimatePresence mode="popLayout">
          <motion.p
            key={entry.key}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: prefersReducedMotion ? 0.12 : 0.28, ease: "easeOut" }}
            className="truncate text-xs leading-snug text-[color:var(--ink-strong)]"
          >
            {entry.text}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  );
}

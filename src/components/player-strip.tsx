"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Layers } from "lucide-react";
import { EmoteBubble } from "@/components/emote-bubble";
import { Meeple } from "@/components/meeple";
import type { ActiveEmote } from "@/lib/active-emotes";
import { seatColor } from "@/lib/player-colors";
import { countOwnedTerritories, reinforceGrant, sumArmiesForPlayer } from "@/lib/reinforce-stats";
import type { PlayerPublic, RoomSnapshot, TerritoryPublicState } from "@/types/game-room";

export function playerName(players: readonly PlayerPublic[], i: number | null | undefined): string {
  if (typeof i !== "number") return "Nobody";
  return players[i]?.displayName.trim() || `Player ${i + 1}`;
}

export function isOut(p: PlayerPublic): boolean {
  return p.status === "eliminated" || p.status === "forfeited";
}

export function statusNote(p: PlayerPublic): string | null {
  if (p.status === "eliminated") return "Knocked out";
  if (p.status === "forfeited") return "Gave up";
  if (p.status === "disconnected") return "Reconnecting";
  return null;
}

type Props = {
  snapshot: RoomSnapshot;
  /** The position on show, which can trail the snapshot while dice roll. */
  territoryState: TerritoryPublicState;
  myPlayerIndex: number | null;
  activeIndex: number | null;
  activeEmotes: ReadonlyMap<number, ActiveEmote>;
  onOpen: () => void;
  compact: boolean;
};

/** Everyone at the table. The card of whoever is playing stands up from the rest. */
export function PlayerStrip({ snapshot, territoryState, myPlayerIndex, activeIndex, activeEmotes, onOpen, compact }: Props) {
  const reduced = useReducedMotion() === true;
  const { players, cardCounts, gameRules } = snapshot;
  const showCards = gameRules?.cardsEnabled === true;
  return (
    <ul
      className={
        compact
          ? "flex shrink-0 gap-2 overflow-x-auto px-3 pb-2.5 pt-2 [scrollbar-width:none]"
          : `grid gap-x-3 gap-y-4 ${players.length > 4 || players.length === 3 ? "grid-cols-3" : "grid-cols-2"}`
      }
    >
      {players.map((p, i) => {
        const regions = countOwnedTerritories(territoryState, i);
        const active = activeIndex === i;
        const out = isOut(p);
        const note = statusNote(p);
        const name = i === myPlayerIndex ? "You" : playerName(players, i);
        const color = seatColor(p.colorIndex);
        const cards = cardCounts?.[i] ?? 0;
        const emote = activeEmotes.get(i);
        return (
          <li key={i} className="relative shrink-0">
            <motion.button
              type="button"
              onClick={onOpen}
              animate={{ y: active ? (compact ? -3 : -6) : 0 }}
              transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 18 }}
              className={`parchment-surface flex w-full items-center text-left ${
                compact ? "min-h-11 gap-1 rounded-xl py-1 pl-1 pr-2.5" : "gap-2.5 rounded-2xl py-2 pl-2 pr-3"
              }`}
              style={active ? { outline: `3px solid ${color.face}`, outlineOffset: 0 } : undefined}
              aria-current={active ? "step" : undefined}
              aria-label={`${name}: ${note ?? `${regions} regions, ${sumArmiesForPlayer(territoryState, i)} armies`}. Open player details`}
            >
              <Meeple color={color} fallen={out} className={compact ? "h-8 w-8" : "h-11 w-11"} />
              {compact ? (
                <span className="font-display text-lg tabular-nums leading-none text-ink-strong">{out ? "Out" : regions}</span>
              ) : (
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-extrabold leading-tight text-ink-strong">{name}</span>
                  <span className="block truncate text-sm leading-snug text-ink-faint">
                    {note ?? `${regions} regions, +${reinforceGrant(territoryState, i)} a turn`}
                  </span>
                </span>
              )}
              {showCards && !out && !compact && (
                <motion.span
                  key={cards}
                  initial={reduced || cards === 0 ? false : { scale: 1.7, rotate: -14 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 380, damping: 12 }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-card-muted px-1.5 py-1 text-sm font-extrabold tabular-nums text-ink"
                  title={`${cards} ${cards === 1 ? "card" : "cards"}`}
                >
                  <Layers className="h-4 w-4" aria-hidden />
                  {cards}
                </motion.span>
              )}
            </motion.button>
            <EmoteBubble
              emoteId={emote?.emoteId ?? null}
              emoteKey={emote?.key ?? null}
              small={compact}
              positionClass={compact ? "absolute inset-0 z-10 flex items-center justify-center" : "absolute -top-5 left-6 z-10"}
            />
          </li>
        );
      })}
    </ul>
  );
}

const PHASES = [
  { id: "reinforce", label: "Reinforce" },
  { id: "attack", label: "Attack" },
  { id: "fortify", label: "Fortify" },
] as const;

/** Where we are in the turn. The marker slides from step to step. */
export function PhaseTabs({ snapshot, compact }: { snapshot: RoomSnapshot; compact: boolean }) {
  const reduced = useReducedMotion() === true;
  const sub = snapshot.playing?.subPhase;
  const current = sub === "spin" ? "reinforce" : sub;
  if (snapshot.phase !== "playing" || !current) {
    if (compact) return null;
    return (
      <p className="font-display text-xl text-felt-ink">
        {snapshot.phase === "ended" ? "Match over" : snapshot.phase === "setupClaim" ? "Setting up: claim regions" : "Setting up: place armies"}
      </p>
    );
  }
  const at = PHASES.findIndex((p) => p.id === current);
  return (
    <ol
      className={`relative grid grid-cols-3 ${compact ? "rounded-xl bg-card-muted" : "w-[21rem] rounded-2xl bg-felt-deep"}`}
      aria-label="Steps in a turn"
    >
      <motion.span
        aria-hidden
        initial={false}
        animate={{ x: `${at * 100}%` }}
        transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 32 }}
        className={`absolute inset-y-0 left-0 w-1/3 ${compact ? "rounded-xl bg-accent" : "parchment-surface rounded-2xl"}`}
      />
      {PHASES.map((p, i) => (
        <li
          key={p.id}
          aria-current={i === at ? "step" : undefined}
          className={`relative font-display text-center transition-colors ${
            compact
              ? `py-2 text-base leading-none ${i === at ? "text-accent-fg" : "text-ink-faint"}`
              : `py-2.5 text-lg leading-tight ${i === at ? "text-accent" : "text-felt-ink-soft"}`
          }`}
        >
          {p.label}
        </li>
      ))}
    </ol>
  );
}

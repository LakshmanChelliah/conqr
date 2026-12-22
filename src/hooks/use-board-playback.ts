"use client";

import { useEffect, useState } from "react";
import { diffBoardMoves, type BoardMove } from "@/lib/board-moves";
import { combatDiceRevealMs } from "@/lib/combat-dice-timing";
import type { RoomSnapshot, TerritoryPublicState } from "@/types/game-room";

export type MoveBatch = {
  seq: number;
  /** What the board looked like before these moves. */
  before: TerritoryPublicState;
  moves: BoardMove[];
  /** Milliseconds until the dice settle; losses and captures wait for it. */
  revealMs: number;
};

type Playback = {
  snapshot: RoomSnapshot;
  /** Fighting regions keep their old armies until the dice settle. */
  held: TerritoryPublicState | null;
  batches: MoveBatch[];
};

/** Recent batches stay mounted so quick moves do not cut each other off. */
const KEEP_BATCHES = 5;

/**
 * Turns the stream of server snapshots into something to watch. The server
 * sends the outcome of a battle at once; this holds the result off the board
 * until the dice have stopped, and lists the moves to animate.
 */
export function useBoardPlayback(snapshot: RoomSnapshot, reducedMotion: boolean) {
  const [state, setState] = useState<Playback>({ snapshot, held: null, batches: [] });

  if (state.snapshot !== snapshot) {
    const moves = diffBoardMoves(state.snapshot, snapshot);
    const battle = moves.find((m) => m.kind === "battle");
    const revealMs = battle && snapshot.lastCombat ? combatDiceRevealMs(snapshot.lastCombat, reducedMotion) : 0;
    const before = state.snapshot.territoryState;
    const last = state.batches[state.batches.length - 1];
    setState({
      snapshot,
      held:
        battle && revealMs > 0
          ? { ...snapshot.territoryState, [battle.from]: before[battle.from]!, [battle.to]: before[battle.to]! }
          : moves.length === 0
            ? state.held
            : null,
      batches:
        moves.length > 0
          ? [...state.batches, { seq: (last?.seq ?? 0) + 1, before, moves, revealMs }].slice(-KEEP_BATCHES)
          : state.batches,
    });
  }

  const { held, batches } = state;
  const latest = batches[batches.length - 1];
  const holding = held !== null;
  const seq = latest?.seq ?? 0;
  const revealMs = latest?.revealMs ?? 0;
  useEffect(() => {
    if (!holding) return;
    const t = window.setTimeout(() => setState((s) => ({ ...s, held: null })), revealMs);
    return () => window.clearTimeout(t);
  }, [holding, seq, revealMs]);

  return { territoryState: held ?? snapshot.territoryState, batches, settling: holding };
}

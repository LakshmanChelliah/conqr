"use client";

import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { CardSymbolIcon, symbolLabel } from "@/components/card-symbol-icon";
import { TableDialog } from "@/components/table-dialog";
import { TERRITORY_BY_ID } from "@/data/risk-board";
import { findValidSets, isValidSet, previewSetBonus } from "@/lib/cards-client";
import { describeMission } from "@/lib/mission-client";
import { playerName } from "@/components/player-strip";
import type { Card, Mission, RoomSnapshot } from "@/types/game-room";

type Props = {
  open: boolean;
  onClose: () => void;
  snapshot: RoomSnapshot;
  hand: Card[];
  mission?: Mission;
  /** True while this player is placing armies, the only time a set can be traded. */
  canTrade: boolean;
  onTrade: (cardIds: [string, string, string]) => void;
};

function cardName(c: Card): string {
  return c.kind === "wild" ? "Wild" : (TERRITORY_BY_ID[c.territoryId]?.name ?? c.territoryId);
}

/** Your hand, dealt out face up, and your secret mission when the match uses them. */
export function CardsDialog({ open, onClose, snapshot, hand, mission, canTrade, onTrade }: Props) {
  const rules = snapshot.gameRules;
  const cardsOn = rules?.cardsEnabled === true;
  return (
    <TableDialog open={open} onClose={onClose} title={cardsOn ? "Your cards" : "Your mission"} width="max-w-xl">
      {rules?.winCondition === "missions" && mission && (
        <div className="parchment-inset-card mb-5 rounded-2xl p-4">
          <p className="font-display text-lg text-ink-strong">Your secret mission</p>
          <p className="mt-1 leading-snug">{describeMission(mission, (i) => playerName(snapshot.players, i))}</p>
        </div>
      )}
      {cardsOn && (
        <Hand
          key={hand.map((c) => c.id).join()}
          hand={hand}
          bonus={previewSetBonus(rules.cardSetMode, snapshot.setsTradedCount ?? 0)}
          canTrade={canTrade}
          onTrade={(ids) => {
            onTrade(ids);
            onClose();
          }}
        />
      )}
    </TableDialog>
  );
}

function Hand({
  hand,
  bonus,
  canTrade,
  onTrade,
}: {
  hand: Card[];
  bonus: number;
  canTrade: boolean;
  onTrade: (ids: [string, string, string]) => void;
}) {
  const reduced = useReducedMotion() === true;
  const sets = useMemo(() => findValidSets(hand), [hand]);
  // Start on a set that works, so trading is one press.
  const [picked, setPicked] = useState<string[]>(() => sets[0] ?? []);
  const trio = picked.map((id) => hand.find((c) => c.id === id)).filter((c): c is Card => c !== undefined);
  const valid = trio.length === 3 && isValidSet(trio);

  if (hand.length === 0) {
    return <p className="leading-snug text-ink-faint">No cards yet. Capture at least one region on your turn to earn one.</p>;
  }

  const toggle = (id: string) =>
    setPicked((now) => (now.includes(id) ? now.filter((x) => x !== id) : now.length < 3 ? [...now, id] : now));

  return (
    <>
      <p className="leading-snug text-ink-faint">
        Three matching cards, or one of each, trade for {bonus} extra armies.
        {hand.length >= 5 ? " You hold five, so you have to trade before placing armies." : ""}
      </p>
      <ul className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-5">
        {hand.map((c, i) => {
          const on = picked.includes(c.id);
          return (
            <motion.li
              key={c.id}
              initial={reduced ? false : { y: -70, rotate: -18, opacity: 0 }}
              animate={{ y: 0, rotate: 0, opacity: 1 }}
              transition={{ type: "spring", stiffness: 300, damping: 22, delay: 0.08 + i * 0.06 }}
            >
              <motion.button
                type="button"
                onClick={() => toggle(c.id)}
                aria-pressed={on}
                aria-label={`${cardName(c)}, ${symbolLabel(c.symbol)}`}
                animate={{ y: on ? -10 : 0 }}
                transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 480, damping: 20 }}
                className={`flex aspect-[5/7] w-full flex-col items-center justify-between rounded-xl border-4 bg-card-raised p-2 text-center shadow-[0_5px_0_var(--card-edge),0_9px_12px_var(--card-shadow)] ${
                  on ? "border-accent" : "border-card-muted"
                }`}
              >
                <span className="text-sm font-extrabold leading-tight text-ink-strong">{cardName(c)}</span>
                <CardSymbolIcon symbol={c.symbol} className="h-9 w-9" />
                <span className="text-xs font-bold text-ink-faint">{symbolLabel(c.symbol)}</span>
              </motion.button>
            </motion.li>
          );
        })}
      </ul>
      <button
        type="button"
        disabled={!valid || !canTrade}
        onClick={() => valid && onTrade([trio[0]!.id, trio[1]!.id, trio[2]!.id])}
        className="btn btn-primary mt-7 w-full"
      >
        {!canTrade
          ? "You can trade when you place armies"
          : sets.length === 0
            ? "No matching set yet"
            : valid
              ? `Trade for ${bonus} armies`
              : picked.length === 3
                ? "Those three do not match"
                : `Pick ${3 - picked.length} more`}
      </button>
    </>
  );
}

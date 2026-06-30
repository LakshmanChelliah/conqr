"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Layers, ShieldAlert, Sparkles, Target, X } from "lucide-react";
import { CardSymbolIcon, symbolLabel } from "@/components/card-symbol-icon";
import { TERRITORY_BY_ID } from "@/data/risk-board";
import { findValidSets, isValidSet, previewSetBonus } from "@/lib/cards-client";
import { describeMission } from "@/lib/mission-client";
import type {
  Card,
  CardSetMode,
  GameRules,
  Mission,
  RoomSnapshot,
} from "@/types/game-room";

type Props = {
  snapshot: RoomSnapshot;
  myPlayerIndex: number | null;
  hand: Card[];
  mission?: Mission;
  /** When true, the player is on their reinforce sub-phase and may trade. */
  isMyTurn: boolean;
  onTrade: (cardIds: [string, string, string]) => void;
};

function rules(snapshot: RoomSnapshot): GameRules | undefined {
  return snapshot.gameRules;
}

/**
 * The "your dossier" panel: mission card (when missions are on) + hand of
 * Risk cards with a `Compose set` modal that auto-detects valid sets.
 */
export function DossierPanel({
  snapshot,
  myPlayerIndex,
  hand,
  mission,
  isMyTurn,
  onTrade,
}: Props) {
  const r = rules(snapshot);
  const cardsOn = Boolean(r?.cardsEnabled);
  const missionsOn = r?.winCondition === "missions";
  const setsTraded = snapshot.setsTradedCount ?? 0;
  const nextBonus = cardsOn ? previewSetBonus(r!.cardSetMode, setsTraded) : 0;
  const forcedTrade = cardsOn && hand.length >= 5;

  const [pickerOpen, setPickerOpen] = useState(false);
  const close = useCallback(() => setPickerOpen(false), []);

  if (!cardsOn && !missionsOn) return null;

  return (
    <>
      <section
        className="parchment-surface flex flex-col gap-3 rounded-2xl p-4 md:p-5"
        aria-label="Your dossier"
      >
        <div className="flex items-center gap-2">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[color:var(--paper-stroke)] bg-[color:var(--wax-gold)]/15 text-[color:var(--wax-gold)]">
            <Layers className="h-3.5 w-3.5" aria-hidden />
          </span>
          <h3 className="display-serif text-base font-semibold tracking-tight text-[color:var(--ink-strong)]">
            Your dossier
          </h3>
          {forcedTrade && (
            <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-[color:var(--wax-red)]/55 bg-[color:var(--wax-red)]/15 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[color:var(--wax-red)]">
              <ShieldAlert className="h-3 w-3" aria-hidden /> Must trade
            </span>
          )}
        </div>

        {missionsOn && mission && (
          <MissionCard
            mission={mission}
            playerLabel={(idx) =>
              snapshot.players[idx]?.displayName?.trim() || `Player ${idx + 1}`
            }
          />
        )}

        {cardsOn && (
          <div className="flex flex-col gap-3">
            <p className="text-xs text-[color:var(--ink-faint)]">
              {hand.length === 0
                ? "Capture a region this turn to earn a card."
                : `${hand.length} card${hand.length === 1 ? "" : "s"} in hand · next set worth `}
              {hand.length > 0 && (
                <span className="font-mono text-[color:var(--wax-gold)]">+{nextBonus} troops</span>
              )}
              {hand.length > 0 && setBonusFootnote(r!.cardSetMode, setsTraded)}
            </p>
            <CardRow hand={hand} />
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                disabled={hand.length < 3}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[color:var(--wax-gold)]/55 bg-[color:var(--wax-gold)]/15 px-4 text-sm font-semibold text-[color:var(--wax-gold)] transition hover:bg-[color:var(--wax-gold)]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" aria-hidden />
                Compose set
              </button>
              {!isMyTurn && hand.length >= 3 && (
                <span className="text-xs text-[color:var(--ink-mist)]">
                  Trades happen on your reinforce phase.
                </span>
              )}
            </div>
          </div>
        )}
      </section>

      <ComposeSetModal
        open={pickerOpen}
        onClose={close}
        hand={hand}
        cardSetMode={r?.cardSetMode}
        setsTraded={setsTraded}
        canTrade={isMyTurn || forcedTrade}
        onConfirm={(ids) => {
          onTrade(ids);
          close();
        }}
        myPlayerIndex={myPlayerIndex}
      />
    </>
  );
}

function setBonusFootnote(mode: CardSetMode, setsTraded: number): string {
  if (mode === "fixed") return " · fixed schedule";
  return setsTraded < 5 ? " · ramping" : " · escalating";
}

function MissionCard({
  mission,
  playerLabel,
}: {
  mission: Mission;
  playerLabel: (idx: number) => string;
}) {
  return (
    <div className="parchment-inset-card rounded-xl border-[color:var(--wax-emerald)]/45 bg-[color:var(--wax-emerald)]/8 p-3">
      <div className="flex items-center gap-2">
        <Target className="h-3.5 w-3.5 text-[color:var(--wax-emerald)]" aria-hidden />
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[color:var(--wax-emerald)]">
          Classified orders
        </p>
      </div>
      <p className="mt-1.5 text-sm leading-relaxed text-[color:var(--ink-strong)]">
        {describeMission(mission, playerLabel)}
      </p>
    </div>
  );
}

function CardRow({ hand }: { hand: Card[] }) {
  if (hand.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/40 px-3 py-3 text-center text-xs text-[color:var(--ink-faint)]">
        No cards yet.
      </p>
    );
  }
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
      {hand.map((c) => (
        <li
          key={c.id}
          className="parchment-inset-card flex items-center justify-between gap-2 rounded-lg px-2.5 py-2"
        >
          <div className="flex min-w-0 items-center gap-2">
            <CardSymbolIcon symbol={c.symbol} />
            <span className="min-w-0 truncate text-xs font-medium text-[color:var(--ink-strong)]">
              {c.kind === "wild"
                ? "Wild"
                : TERRITORY_BY_ID[c.territoryId]?.name ?? c.territoryId}
            </span>
          </div>
          <span className="font-mono text-[9px] uppercase tracking-wider text-[color:var(--ink-faint)]">
            {symbolLabel(c.symbol).slice(0, 3)}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ComposeSetModal({
  open,
  onClose,
  hand,
  cardSetMode,
  setsTraded,
  canTrade,
  onConfirm,
  myPlayerIndex,
}: {
  open: boolean;
  onClose: () => void;
  hand: Card[];
  cardSetMode: CardSetMode | undefined;
  setsTraded: number;
  canTrade: boolean;
  onConfirm: (ids: [string, string, string]) => void;
  myPlayerIndex: number | null;
}) {
  const prefersReducedMotion = useReducedMotion();
  const [selected, setSelected] = useState<string[]>([]);
  void myPlayerIndex;

  useEffect(() => {
    if (!open) {
      /* eslint-disable-next-line react-hooks/set-state-in-effect -- reset when the modal closes */
      setSelected([]);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const validSets = useMemo(() => findValidSets(hand), [hand]);
  const trio = useMemo(() => {
    if (selected.length !== 3) return null;
    const subset = selected
      .map((id) => hand.find((c) => c.id === id))
      .filter((c): c is Card => Boolean(c));
    if (subset.length !== 3) return null;
    return subset;
  }, [selected, hand]);
  const trioValid = trio ? isValidSet(trio) : false;
  const nextBonus = cardSetMode ? previewSetBonus(cardSetMode, setsTraded) : 0;

  const toggle = useCallback((id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return prev;
      return [...prev, id];
    });
  }, []);

  const portalTarget = useMemo(() => (typeof document === "undefined" ? null : document.body), []);
  if (!portalTarget) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-[color:var(--ink-strong)]/55 p-3 backdrop-blur-md sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.1 : 0.22 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="compose-set-title"
        >
          <motion.div
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
            transition={{ duration: prefersReducedMotion ? 0.12 : 0.28 }}
            className="parchment-surface-strong relative w-full max-w-lg rounded-2xl p-5 md:p-6"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close compose set"
              className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full text-[color:var(--ink-faint)] transition hover:bg-[color:var(--parchment-deep)] hover:text-[color:var(--ink-strong)]"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
            <h2 id="compose-set-title" className="display-serif text-lg font-semibold tracking-tight text-[color:var(--ink-strong)]">
              Compose a set
            </h2>
            <p className="mt-1 text-xs text-[color:var(--ink-faint)]">
              Pick 3 cards: all same symbol, one of each, or two same + a wild. Next set is worth{" "}
              <span className="font-mono text-[color:var(--wax-gold)]">+{nextBonus} troops</span>.
            </p>

            <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {hand.map((c) => {
                const checked = selected.includes(c.id);
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      aria-pressed={checked}
                      onClick={() => toggle(c.id)}
                      className={`parchment-inset-card flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] ${
                        checked
                          ? "border-[color:var(--wax-gold)] bg-[color:var(--wax-gold)]/12"
                          : "hover:bg-[color:var(--parchment-deep)]/40"
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <CardSymbolIcon symbol={c.symbol} />
                        <span className="min-w-0 truncate text-xs font-medium text-[color:var(--ink-strong)]">
                          {c.kind === "wild"
                            ? "Wild"
                            : TERRITORY_BY_ID[c.territoryId]?.name ?? c.territoryId}
                        </span>
                      </span>
                      <span className="font-mono text-[9px] uppercase tracking-wider text-[color:var(--ink-faint)]">
                        {symbolLabel(c.symbol).slice(0, 3)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>

            {validSets.length > 0 && selected.length === 0 && (
              <div className="mt-4 rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/60 p-3">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[color:var(--ink-faint)]">
                  Suggestion
                </p>
                <p className="mt-1 text-xs leading-snug text-[color:var(--ink-strong)]">
                  {validSets.length} valid set{validSets.length === 1 ? "" : "s"} detected. Tap a card to start.
                </p>
              </div>
            )}

            <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-transparent px-3 text-xs font-semibold uppercase tracking-wide text-[color:var(--ink-faint)] hover:text-[color:var(--wax-red)]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!trioValid || !canTrade}
                onClick={() => {
                  if (!trio || !trioValid) return;
                  onConfirm([trio[0]!.id, trio[1]!.id, trio[2]!.id]);
                }}
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[color:var(--wax-emerald)]/60 bg-[color:var(--wax-emerald)]/25 px-5 text-sm font-bold text-[color:var(--wax-emerald)] shadow-[0_4px_18px_-6px_rgba(44,107,58,0.5)] transition hover:bg-[color:var(--wax-emerald)]/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {trioValid && canTrade
                  ? `Trade for +${nextBonus}`
                  : !canTrade
                    ? "Not your turn"
                    : selected.length === 3
                      ? "Invalid set"
                      : `Pick ${3 - selected.length} more`}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    portalTarget
  );
}

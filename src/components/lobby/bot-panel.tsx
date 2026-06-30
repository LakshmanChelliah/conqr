"use client";

import { motion } from "framer-motion";
import { Bot, Plus } from "lucide-react";
import { useState } from "react";
import type { BotDifficulty } from "@/types/game-room";

const MAX_SEATS = 6;

type Props = {
  /** Current lobby seat count (humans + bots). */
  playerCount: number;
  /** True when the PartyKit socket is open and the action can be sent. */
  isConnectionOpen: boolean;
  /** Host action: insert a bot at the chosen difficulty. */
  onAddBot: (difficulty: BotDifficulty) => void;
};

const DIFFICULTIES: ReadonlyArray<{ id: BotDifficulty; label: string; blurb: string }> = [
  { id: "recruit", label: "Recruit", blurb: "Greedy, no chains. Easy practice." },
  { id: "veteran", label: "Veteran", blurb: "EV-positive chains, focused deploy." },
  { id: "general", label: "General", blurb: "Continent + mission-aware, hunts eliminations." },
];

/**
 * Host-only widget for filling the remaining lobby seats with bots. Always
 * rendered for the host while in lobby; disables the add button when the
 * lobby is full or the socket isn't open. Hidden entirely for non-hosts.
 */
export function BotPanel({ playerCount, isConnectionOpen, onAddBot }: Props) {
  const [pending, setPending] = useState<BotDifficulty>("recruit");
  const full = playerCount >= MAX_SEATS;
  const disabled = full || !isConnectionOpen;
  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.14 }}
      aria-labelledby="bot-panel-heading"
      className="parchment-surface relative overflow-hidden rounded-2xl p-5 md:p-6 lg:col-start-1 lg:row-start-3 lg:min-h-0 lg:self-start"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--wax-emerald)]/15 text-[color:var(--wax-emerald)]">
          <Bot className="h-5 w-5" aria-hidden />
        </div>
        <div className="min-w-0 flex-1">
          <h2
            id="bot-panel-heading"
            className="display-serif text-lg font-semibold tracking-tight text-[color:var(--ink-strong)]"
          >
            Fill seats with bots
          </h2>
          <p className="mt-0.5 text-sm text-[color:var(--ink-faint)]">
            Add up to {MAX_SEATS - playerCount} more AI opponent{MAX_SEATS - playerCount === 1 ? "" : "s"}; humans always seat first.
          </p>
        </div>
      </div>

      <div
        role="radiogroup"
        aria-labelledby="bot-panel-difficulty-label"
        className="mt-4 flex flex-col gap-2"
      >
        <span id="bot-panel-difficulty-label" className="sr-only">
          Bot difficulty
        </span>
        {DIFFICULTIES.map((d) => {
          const checked = pending === d.id;
          return (
            <button
              key={d.id}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => setPending(d.id)}
              className={`group flex items-start gap-3 rounded-xl border px-3 py-2.5 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] ${
                checked
                  ? "border-[color:var(--wax-emerald)] bg-[color:var(--wax-emerald)]/10"
                  : "border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/60 hover:bg-[color:var(--parchment-deep)]/50"
              }`}
            >
              <span
                className={`mt-1 h-3 w-3 shrink-0 rounded-full border-2 ${
                  checked
                    ? "border-[color:var(--wax-emerald)] bg-[color:var(--wax-emerald)]"
                    : "border-[color:var(--ink-faint)]"
                }`}
                aria-hidden
              />
              <span className="min-w-0">
                <span className="block font-medium text-[color:var(--ink-strong)]">{d.label}</span>
                <span className="mt-0.5 block text-xs leading-snug text-[color:var(--ink-faint)]">{d.blurb}</span>
              </span>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        disabled={disabled}
        onClick={() => onAddBot(pending)}
        className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-[color:var(--wax-emerald)]/60 bg-[color:var(--wax-emerald)]/15 px-5 text-sm font-semibold text-[color:var(--wax-emerald)] transition hover:bg-[color:var(--wax-emerald)]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] disabled:cursor-not-allowed disabled:opacity-50"
      >
        <Plus className="h-4 w-4" aria-hidden />
        {full ? "Lobby is full" : `Add ${pending} bot`}
      </button>
    </motion.section>
  );
}

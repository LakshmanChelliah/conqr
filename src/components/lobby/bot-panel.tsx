"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { ChoiceRow } from "@/components/lobby/setting-controls";
import type { BotDifficulty } from "@/types/game-room";

export const BOT_LEVELS: ReadonlyArray<{ id: BotDifficulty; label: string; blurb: string }> = [
  { id: "recruit", label: "Easy", blurb: "Attacks whatever is next door. Good for learning." },
  { id: "veteran", label: "Medium", blurb: "Only takes fights it expects to win." },
  { id: "general", label: "Hard", blurb: "Goes for whole continents and finishes off weak players." },
];

type Props = {
  /** Seats still open. */
  seatsLeft: number;
  isConnectionOpen: boolean;
  onAddBot: (difficulty: BotDifficulty) => void;
};

/** Host only: fill empty seats with computer players. */
export function BotPanel({ seatsLeft, isConnectionOpen, onAddBot }: Props) {
  const [level, setLevel] = useState<BotDifficulty>("veteran");
  const full = seatsLeft <= 0;
  return (
    <section aria-labelledby="lobby-bots" className="parchment-surface rounded-3xl p-5 md:p-6">
      <h2 id="lobby-bots" className="font-display text-2xl text-ink-strong">
        Add bots
      </h2>
      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-center">
        <ChoiceRow label="Bot level" value={level} options={BOT_LEVELS} onChange={setLevel} />
        <button type="button" disabled={full || !isConnectionOpen} onClick={() => onAddBot(level)} className="btn btn-quiet flex-1">
          <Plus className="h-5 w-5" aria-hidden />
          {full ? "All seats taken" : "Add a bot"}
        </button>
      </div>
      <p className="mt-3 text-ink-faint">{BOT_LEVELS.find((l) => l.id === level)?.blurb}</p>
    </section>
  );
}

"use client";

import { Crosshair, Sparkles, Swords, Wand2 } from "lucide-react";
import type { CardSymbol } from "@/types/game-room";

const TONE: Record<CardSymbol, string> = {
  infantry: "var(--wax-emerald)",
  cavalry: "var(--wax-red)",
  artillery: "var(--wax-gold)",
  wild: "var(--ink-strong)",
};

const ICON_FOR_SYMBOL = {
  infantry: Crosshair,
  cavalry: Swords,
  artillery: Sparkles,
  wild: Wand2,
} as const;

/**
 * Tiny card symbol badge used both in the dossier hand and in the
 * roster card-count chip. Pure-presentational; tone comes from the parchment
 * palette so it reads on the parchment + command themes.
 */
export function CardSymbolIcon({
  symbol,
  className,
}: {
  symbol: CardSymbol;
  className?: string;
}) {
  const Icon = ICON_FOR_SYMBOL[symbol];
  return (
    <span
      className={className ?? "inline-flex h-5 w-5 items-center justify-center"}
      style={{ color: TONE[symbol] }}
      aria-hidden
    >
      <Icon className="h-3.5 w-3.5" strokeWidth={2.5} />
    </span>
  );
}

export function symbolLabel(symbol: CardSymbol): string {
  switch (symbol) {
    case "infantry":
      return "Infantry";
    case "cavalry":
      return "Cavalry";
    case "artillery":
      return "Artillery";
    case "wild":
      return "Wild";
  }
}

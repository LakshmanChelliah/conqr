import type { CardSymbol } from "@/types/game-room";

/** Solid cut-out shapes, like the print on a real card. */
const SHAPE: Record<CardSymbol, { d: string; fill: string }> = {
  // Foot soldier
  infantry: {
    d: "M12 2a3.6 3.6 0 0 1 2.4 6.3c2.6.6 4.3 2 4.3 4 0 1.3-1 1.7-2.7 1.700L18 21H13.400L12 17.5 10.6 21H6l2-7c-1.7 0-2.7-.4-2.7-1.7 0-2 1.7-3.4 4.3-4A3.6 3.6 0 0 1 12 2z",
    fill: "var(--success)",
  },
  // Knight's head
  cavalry: {
    d: "M8 21h10.500c.6-5 .4-9.6-2.2-13C14.9 6.2 13 5.2 10.8 5L9.5 2.5 8.6 5.600C6.4 7 4.7 9.6 3.5 12.600c-.4 1 .2 1.9 1.2 2.100l1.5.3 3.4-2.200c.7 2.3-1.9 4.4-1.6 8.200z",
    fill: "var(--accent)",
  },
  // Cannon
  artillery: {
    d: "M2.5 9.5 17 4.500l1.6 4.7-6.2 2.100A5 5 0 1 1 5 14.500l-1-.9zM8.5 14a2.3 2.3 0 1 0 0 4.6 2.3 2.3 0 0 0 0-4.600zM14.5 15l6.5 3.3-1 2.2-7-3z",
    fill: "var(--gold)",
  },
  wild: {
    d: "M12 1.800l2.9 6.5 7.1.8-5.3 4.7 1.5 7L12 17.3 5.8 20.800l1.5-7L2 9.100l7.1-.8z",
    fill: "var(--ink-strong)",
  },
};

export function CardSymbolIcon({ symbol, className = "h-5 w-5" }: { symbol: CardSymbol; className?: string }) {
  const s = SHAPE[symbol];
  return (
    <svg viewBox="0 0 24 24" className={`shrink-0 ${className}`} aria-hidden>
      <path d={s.d} fill={s.fill} fillRule="evenodd" />
    </svg>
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

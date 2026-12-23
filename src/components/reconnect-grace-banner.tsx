"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { playerName } from "@/components/player-strip";
import type { PlayerPublic } from "@/types/game-room";

/** Counts down the seats that dropped off. Laid over the board so nothing jumps. */
export function ReconnectGraceBanner({ players }: { players: PlayerPublic[] }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const gone = players.filter((p) => p.status === "disconnected" && p.reconnectDeadlineMs !== undefined);
  if (gone.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-4" role="status">
      <ul className="parchment-surface rounded-2xl px-4 py-2.5 font-bold text-ink-strong">
        {gone.map((p) => (
          <li key={p.playerIndex} className="flex items-center gap-2">
            <WifiOff className="h-5 w-5 shrink-0 text-ink-faint" aria-hidden />
            {playerName(players, p.playerIndex)} lost connection,{" "}
            {Math.max(0, Math.ceil(((p.reconnectDeadlineMs ?? 0) - now) / 1000))}s to come back
          </li>
        ))}
      </ul>
    </div>
  );
}

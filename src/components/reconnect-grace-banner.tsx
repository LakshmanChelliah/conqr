"use client";

import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import type { PlayerPublic } from "@/types/game-room";

export function ReconnectGraceBanner({ players }: { players: PlayerPublic[] }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const disconnected = players.filter(
    (p) => p.status === "disconnected" && p.reconnectDeadlineMs !== undefined
  );
  if (disconnected.length === 0) return null;
  return (
    <div
      role="status"
      className="rounded-xl border border-sky-500/35 bg-sky-950/45 px-4 py-3 text-sm text-sky-100 shadow-lg backdrop-blur-sm md:text-sm"
    >
      <div className="flex items-start gap-2">
        <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-sky-50">Player reconnecting</p>
          <ul className="mt-1.5 list-inside list-disc space-y-1 text-sky-200/95">
            {disconnected.map((p) => {
              const sec = Math.max(0, Math.ceil(((p.reconnectDeadlineMs ?? 0) - now) / 1000));
              const name = p.displayName.trim() || `Player ${p.playerIndex + 1}`;
              return (
                <li key={p.playerIndex}>
                  {name}, {sec}s left to rejoin
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}

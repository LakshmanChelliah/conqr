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
      className="rounded-xl border border-[#1f3a8a]/45 bg-[#1f3a8a]/10 px-4 py-3 text-sm text-[#142457] shadow-md md:text-sm"
    >
      <div className="flex items-start gap-2">
        <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-[#1f3a8a]" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="display-serif font-semibold text-[#142457]">Player reconnecting</p>
          <ul className="mt-1.5 list-inside list-disc space-y-1 text-[#1f3a8a]">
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

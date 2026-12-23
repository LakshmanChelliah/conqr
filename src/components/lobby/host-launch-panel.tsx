"use client";

import type { PlayerPublic } from "@/types/game-room";

type Props = {
  players: PlayerPublic[];
  hostName: string | null;
  isHost: boolean;
  isConnectionOpen: boolean;
  onStartGame: () => void;
};

/** The one next step for the whole table. Stays in reach at the bottom of a phone. */
export function HostLaunchPanel({ players, hostName, isHost, isConnectionOpen, onStartGame }: Props) {
  const waiting = players.filter((p) => !p.profileApplied).length;
  const enough = players.length >= 2;
  const ready = enough && waiting === 0;
  const note = !enough
    ? isHost
      ? "Invite a friend or add a bot to start."
      : "Waiting for more players."
    : waiting > 0
      ? `Waiting for ${waiting} ${waiting === 1 ? "player" : "players"} to pick a name.`
      : isHost
        ? "Everyone is ready."
        : `Waiting for ${hostName ?? "the host"} to start.`;

  return (
    <div className="parchment-surface-strong sticky bottom-3 z-20 flex flex-col gap-3 rounded-3xl p-4 sm:flex-row sm:items-center sm:justify-between lg:static lg:flex-col lg:items-stretch lg:p-6">
      <p role="status" className="px-1 font-bold text-ink">
        {note}
      </p>
      {isHost && (
        <button type="button" onClick={onStartGame} disabled={!isConnectionOpen || !ready} className="btn btn-primary text-xl sm:min-w-48">
          Start the game
        </button>
      )}
    </div>
  );
}

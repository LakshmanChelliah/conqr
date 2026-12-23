"use client";

import { useRouter } from "next/navigation";

/**
 * "Start a game" opens a fresh room; "Quickmatch" adds `?quickmatch=bots`, which
 * the room reads on mount to seat you, add three bots, and start.
 */
export function CreateRoomButton({ className = "" }: { className?: string }) {
  const router = useRouter();
  return (
    <div className={`flex flex-col gap-3 sm:flex-row ${className}`}>
      <button type="button" onClick={() => router.push(`/game/${crypto.randomUUID()}`)} className="btn btn-primary min-h-14 px-7 text-xl">
        Start a game
      </button>
      <button type="button" onClick={() => router.push(`/game/${crypto.randomUUID()}?quickmatch=bots`)} className="btn min-h-14 px-7 text-xl">
        Quickmatch vs 3 bots
      </button>
    </div>
  );
}

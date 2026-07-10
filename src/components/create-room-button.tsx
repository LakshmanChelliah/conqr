"use client";

import { Bot } from "lucide-react";
import { useRouter } from "next/navigation";

export type CreateRoomButtonProps = {
  className?: string;
};

/**
 * Primary "Start a game" CTA plus a secondary "Quickmatch vs bots" button.
 * Quickmatch attaches a `?quickmatch=bots` query param the game room reads on
 * mount: it auto-fills the host seat, adds 3 Veteran bots, and starts.
 */
export function CreateRoomButton({ className = "" }: CreateRoomButtonProps) {
  const router = useRouter();

  return (
    <div className={`flex w-full flex-col gap-2 ${className}`.trim()}>
      <button
        type="button"
        onClick={() => router.push(`/game/${crypto.randomUUID()}`)}
        className="inline-flex min-h-12 w-full min-w-[48px] items-center justify-center rounded-xl bg-[color:var(--wax-red)] px-6 text-lg font-semibold text-white shadow-sm transition hover:bg-[color:var(--wax-red-bright)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-red)] md:min-h-11 md:text-base"
      >
        Start a game
      </button>
      <button
        type="button"
        onClick={() => router.push(`/game/${crypto.randomUUID()}?quickmatch=bots`)}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--ops-surface)] px-5 text-base font-semibold text-[color:var(--ink-strong)] transition hover:bg-[color:var(--ops-surface-muted)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-red)] md:min-h-10 md:text-sm"
      >
        <Bot className="h-4 w-4 text-[color:var(--ink-faint)]" aria-hidden /> Quickmatch vs 3 bots
      </button>
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";

export type CreateRoomButtonProps = {
  className?: string;
};

export function CreateRoomButton({ className = "" }: CreateRoomButtonProps) {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={() => router.push(`/game/${crypto.randomUUID()}`)}
      className={`inline-flex min-h-12 w-full min-w-[48px] items-center justify-center rounded-lg border-2 border-[color:var(--wax-red)] bg-[color:var(--wax-red)] px-6 text-lg font-semibold text-[color:var(--parchment-bg)] shadow-[0_6px_20px_-6px_rgba(155,28,28,0.45)] transition hover:bg-[color:var(--wax-red-bright)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] md:min-h-11 md:text-base ${className}`.trim()}
    >
      Start a game
    </button>
  );
}

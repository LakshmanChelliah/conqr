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
      className={`inline-flex min-h-12 w-full min-w-[48px] items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-6 text-lg font-medium text-cyan-300 shadow-[0_0_20px_-4px_rgba(34,211,238,0.35)] transition hover:bg-cyan-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 sm:w-auto md:min-h-11 md:text-base ${className}`.trim()}
    >
      Create war room
    </button>
  );
}

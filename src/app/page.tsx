/**
 * Home: the board on the table, and the two ways to start. Room ids are created
 * client-side (`crypto.randomUUID`) and routed to `/game/[roomId]`, so a room is
 * shareable by URL alone.
 */
import { CreateRoomButton } from "@/components/create-room-button";
import { HomeBoard } from "@/components/home-board";

export default function Home() {
  return (
    <main className="relative flex flex-1 flex-col overflow-hidden lg:min-h-[38rem] lg:justify-center">
      <div className="relative z-10 mx-auto w-full max-w-[88rem] px-5 pt-1 md:px-12 md:pt-8 sideways:pt-0 lg:px-20 lg:pb-16 lg:pt-0">
        <h1 className="home-wordmark font-display text-felt-ink">Conqr.net</h1>
        <p className="mt-5 max-w-[23rem] text-balance text-xl font-bold leading-snug text-felt-ink md:mt-8 md:text-2xl sideways:mt-4 sideways:text-lg">
          Take the world from your friends. Give it back when they stop talking to you.
        </p>
        <CreateRoomButton className="mt-6 md:mt-8 sideways:mt-5 sideways:max-w-[17rem] sideways:!flex-col lg:max-w-xs lg:!flex-col" />
        <p className="mt-6 max-w-[21rem] sideways:hidden font-bold text-felt-ink-soft">Share one link and everyone lands in the same room.</p>
      </div>
      <HomeBoard />
    </main>
  );
}

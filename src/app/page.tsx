/**
 * Home: the board on the table, and the two ways to start. Room ids are created
 * client-side (`crypto.randomUUID`) and routed to `/game/[roomId]`, so a room is
 * shareable by URL alone.
 */
import { CreateRoomButton } from "@/components/create-room-button";
import { HomeBoard } from "@/components/home-board";

export default function Home() {
  return (
    <main className="relative flex flex-1 flex-col overflow-hidden md:min-h-[38rem] md:justify-center">
      <div className="relative z-10 mx-auto w-full max-w-[88rem] px-5 pt-1 md:px-12 md:pb-16 md:pt-0 lg:px-20">
        <h1 className="home-wordmark font-display text-felt-ink">Conqr</h1>
        <p className="mt-5 max-w-[26rem] text-xl font-bold leading-snug text-felt-ink md:mt-8 md:text-2xl">
          Take the world from your friends. Give it back when they stop talking to you.
        </p>
        <CreateRoomButton className="mt-6 md:mt-8 md:max-w-xs md:!flex-col" />
        <p className="mt-6 max-w-[21rem] font-bold text-felt-ink-soft">Share one link and everyone lands in the same room.</p>
      </div>
      <HomeBoard />
    </main>
  );
}

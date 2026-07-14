/**
 * Marketing / entry home: brand-forward first viewport with Start a game and
 * Quickmatch CTAs. Room ids are created client-side (`crypto.randomUUID`) and
 * routed to `/game/[roomId]` — shareable by URL alone.
 */
import { CreateRoomButton } from "@/components/create-room-button";
import { HomeBoardMapLogo } from "@/components/home-board-map-logo";

/** Fills first screen below global header (~4rem); scrolls only if content exceeds viewport */
const VIEWPORT_MAIN = "min-h-[calc(100dvh-4rem)] max-h-[calc(100dvh-4rem)]";

export default function Home() {
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_70%_50%_at_20%_0%,rgba(232,93,4,0.08),transparent_55%)]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_55%_45%_at_100%_100%,rgba(5,150,105,0.06),transparent_50%)]"
        aria-hidden
      />

      <main
        className={`relative flex w-full flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-3 ${VIEWPORT_MAIN} md:py-4 max-md:[@media(max-height:35rem)]:max-h-none max-md:[@media(max-height:35rem)]:min-h-0`}
      >
        <div className="grid w-full max-w-4xl grid-cols-1 items-center gap-6 sm:gap-8 md:grid-cols-2 md:gap-10 lg:max-w-5xl">
          <div className="flex w-full min-w-0 shrink-0 justify-center md:justify-end md:pr-2">
            <HomeBoardMapLogo compact />
          </div>

          <div className="flex min-h-0 w-full min-w-0 flex-col items-center gap-5 text-center md:items-start md:gap-6 md:text-left">
            <div className="min-w-0">
              <h1 className="display-serif text-4xl tracking-tight text-[color:var(--ink-strong)] md:text-5xl lg:text-6xl">
                Conqr
              </h1>
              <p className="mt-2 text-pretty text-base leading-snug text-[color:var(--ink-faint)] md:mt-3 md:text-lg">
                Fortify borders. Roll the dice. Paint the map.
              </p>
            </div>

            <div className="mx-auto flex w-full max-w-sm flex-col items-stretch gap-2 md:mx-0 md:max-w-md">
              <CreateRoomButton />
              <p className="hidden w-full text-pretty text-center text-sm leading-relaxed text-[color:var(--ink-faint)] sm:block md:text-left">
                Share one link — everyone lands in the same room.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

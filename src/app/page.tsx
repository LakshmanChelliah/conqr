import { CreateRoomButton } from "@/components/create-room-button";
import { HomeBoardMapLogo } from "@/components/home-board-map-logo";
import { Dices, Globe2, Users } from "lucide-react";

/** Fills first screen below global header (~4rem); scrolls only if content exceeds viewport */
const VIEWPORT_MAIN = "min-h-[calc(100dvh-4rem)] max-h-[calc(100dvh-4rem)]";

export default function Home() {
  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_90%_55%_at_50%_-15%,rgba(34,211,238,0.14),transparent_55%)]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_50%_45%_at_100%_110%,rgba(180,83,9,0.12),transparent_50%)]"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,rgba(15,23,42,0.2),transparent_30%,rgba(15,23,42,0.85))]"
        aria-hidden
      />

      <main
        className={`relative flex w-full flex-1 flex-col items-center justify-center overflow-y-auto px-4 py-3 ${VIEWPORT_MAIN} md:py-4 max-md:[@media(max-height:35rem)]:max-h-none max-md:[@media(max-height:35rem)]:min-h-0`}
      >
        <div className="grid w-full max-w-4xl grid-cols-1 items-center gap-3 sm:gap-4 md:grid-cols-2 md:gap-8 md:py-1 lg:max-w-5xl">
          <div className="flex w-full min-w-0 shrink-0 justify-center md:justify-end md:pr-2">
            <HomeBoardMapLogo compact />
          </div>

          <div className="flex min-h-0 w-full min-w-0 flex-col items-center gap-3 text-center md:items-start md:gap-3.5 md:text-left">
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.35em] text-amber-400/95 md:text-[11px] md:tracking-[0.4em]">
                Global domination
              </p>
              <p className="mt-1 text-xs font-medium tracking-wide text-cyan-400/90 md:mt-2 md:text-sm">conqr.net</p>
              <h1 className="mt-0.5 text-3xl font-bold tracking-tight text-slate-50 md:mt-1 md:text-4xl lg:text-5xl">
                Conqr
              </h1>
              <p className="mt-1.5 text-pretty text-base font-semibold leading-snug text-slate-200 md:mt-2 md:text-lg lg:text-xl">
                Fortify borders. Roll the dice. Paint the map.
              </p>
            </div>

            <ul
              className="flex w-full max-w-md flex-wrap justify-center gap-x-2 gap-y-2 md:max-w-none md:justify-start"
              aria-label="Key features"
            >
              <li
                className="inline-flex items-center gap-2 rounded-lg border border-white/5 bg-slate-900/40 px-2.5 py-1.5 backdrop-blur-sm"
                aria-label="Fair rolls: the game picks every dice result so no one can cheat"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-amber-500/20 bg-amber-500/10 text-amber-400">
                  <Dices className="h-4 w-4" aria-hidden />
                </span>
                <span className="text-left text-[11px] font-medium leading-tight text-slate-100 sm:text-xs">
                  Fair rolls
                </span>
              </li>
              <li
                className="inline-flex items-center gap-2 rounded-lg border border-white/5 bg-slate-900/40 px-2.5 py-1.5 backdrop-blur-sm"
                aria-label="Hold whole continents for bonus armies each turn"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
                  <Globe2 className="h-4 w-4" aria-hidden />
                </span>
                <span className="text-left text-[11px] font-medium leading-tight text-slate-100 sm:text-xs">
                  Continent bonuses
                </span>
              </li>
              <li
                className="inline-flex items-center gap-2 rounded-lg border border-white/5 bg-slate-900/40 px-2.5 py-1.5 backdrop-blur-sm"
                aria-label="Friends open your invite link and land in your game with you"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-cyan-500/20 bg-cyan-500/10 text-cyan-400">
                  <Users className="h-4 w-4" aria-hidden />
                </span>
                <span className="text-left text-[11px] font-medium leading-tight text-slate-100 sm:text-xs">
                  Invite link
                </span>
              </li>
            </ul>

            <div className="mx-auto flex w-full max-w-sm flex-col items-stretch gap-1.5 md:mx-0 md:max-w-md">
              <CreateRoomButton />
              <p className="hidden w-full text-pretty text-center text-xs leading-relaxed text-slate-500 sm:block">
                Send your friends the link and everyone lands at the same table.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

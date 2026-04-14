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
          <div className="flex shrink-0 justify-center md:justify-end md:pr-2">
            <HomeBoardMapLogo compact />
          </div>

          <div className="flex min-h-0 min-w-0 flex-col items-center gap-3 text-center md:items-start md:gap-3.5 md:text-left">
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
              <details className="mt-2 max-w-md md:max-w-lg [&_summary::-webkit-details-marker]:hidden">
                <summary className="cursor-pointer list-none font-mono text-[10px] font-medium uppercase tracking-wider text-cyan-400/85 outline-none transition hover:text-cyan-300 focus-visible:rounded focus-visible:ring-2 focus-visible:ring-cyan-400/45 md:text-[11px]">
                  <span className="underline decoration-cyan-400/35 decoration-1 underline-offset-2">How it works</span>
                </summary>
                <p className="mt-2 text-pretty text-left text-sm leading-relaxed text-slate-400 md:text-sm">
                  The same 42-territory world board you fight over in-game — now as your briefing screen. Create a room,
                  share the link, and march in real time over PartyKit.
                </p>
              </details>
            </div>

            <ul
              className="flex w-full max-w-md flex-wrap justify-center gap-x-2 gap-y-2 md:max-w-none md:justify-start"
              aria-label="Key features"
            >
              <li
                className="inline-flex items-center gap-2 rounded-lg border border-white/5 bg-slate-900/40 px-2.5 py-1.5 backdrop-blur-sm"
                aria-label="Server dice: no client-side rerolls"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-amber-500/20 bg-amber-500/10 text-amber-400">
                  <Dices className="h-4 w-4" aria-hidden />
                </span>
                <span className="text-left text-[11px] font-medium leading-tight text-slate-100 sm:text-xs">
                  Server dice
                </span>
              </li>
              <li
                className="inline-flex items-center gap-2 rounded-lg border border-white/5 bg-slate-900/40 px-2.5 py-1.5 backdrop-blur-sm"
                aria-label="Six continents: classic Risk-style bonuses"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
                  <Globe2 className="h-4 w-4" aria-hidden />
                </span>
                <span className="text-left text-[11px] font-medium leading-tight text-slate-100 sm:text-xs">
                  Six continents
                </span>
              </li>
              <li
                className="inline-flex items-center gap-2 rounded-lg border border-white/5 bg-slate-900/40 px-2.5 py-1.5 backdrop-blur-sm"
                aria-label="Drop-in lobby: one URL, full sync"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-cyan-500/20 bg-cyan-500/10 text-cyan-400">
                  <Users className="h-4 w-4" aria-hidden />
                </span>
                <span className="text-left text-[11px] font-medium leading-tight text-slate-100 sm:text-xs">
                  Drop-in lobby
                </span>
              </li>
            </ul>

            <div className="flex w-full max-w-sm flex-col items-stretch gap-1.5 md:max-w-md md:items-start">
              <CreateRoomButton />
              <p className="hidden text-center text-xs leading-relaxed text-slate-500 sm:block md:text-left">
                Share the room link — allies and rivals join the same table instantly.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

import { CreateRoomButton } from "@/components/create-room-button";
import { HomeBoardMapLogo } from "@/components/home-board-map-logo";
import { Dices, Globe2, Users } from "lucide-react";

export default function Home() {
  return (
    <div className="relative flex flex-1 flex-col">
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

      <main className="relative flex w-full flex-1 flex-col items-center justify-center px-4 py-14 md:py-20">
        <div className="flex w-full max-w-lg flex-col items-center gap-9 md:gap-10">
          <HomeBoardMapLogo />

          <div className="text-center">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.4em] text-amber-400/95">
              Global domination
            </p>
            <p className="mt-3 text-sm font-medium tracking-wide text-cyan-400/90">conqr.net</p>
            <h1 className="mt-1 text-4xl font-bold tracking-tight text-slate-50 md:text-5xl">Conqr</h1>
            <p className="mt-3 text-lg font-semibold leading-snug text-slate-200 md:text-xl">
              Fortify borders. Roll the dice. Paint the map.
            </p>
            <p className="mt-4 text-pretty text-base leading-relaxed text-slate-400 md:text-sm">
              The same 42-territory world board you fight over in-game — now as your briefing screen. Create a
              room, share the link, and march in real time over PartyKit.
            </p>
          </div>

          <ul className="flex w-full max-w-md flex-col gap-3 text-left sm:flex-row sm:flex-wrap sm:justify-center sm:gap-x-6 sm:gap-y-3">
            <li className="flex min-h-11 items-center gap-3 rounded-xl border border-white/5 bg-slate-900/40 px-4 py-2.5 backdrop-blur-sm sm:min-h-0 sm:inline-flex sm:rounded-lg sm:py-2">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-amber-500/20 bg-amber-500/10 text-amber-400 sm:h-10 sm:w-10">
                <Dices className="h-5 w-5" aria-hidden />
              </span>
              <span className="text-sm leading-snug text-slate-300">
                <span className="font-medium text-slate-100">Server dice</span>
                <span className="block text-xs text-slate-500">No client-side rerolls</span>
              </span>
            </li>
            <li className="flex min-h-11 items-center gap-3 rounded-xl border border-white/5 bg-slate-900/40 px-4 py-2.5 backdrop-blur-sm sm:min-h-0 sm:inline-flex sm:rounded-lg sm:py-2">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-400 sm:h-10 sm:w-10">
                <Globe2 className="h-5 w-5" aria-hidden />
              </span>
              <span className="text-sm leading-snug text-slate-300">
                <span className="font-medium text-slate-100">Six continents</span>
                <span className="block text-xs text-slate-500">Classic Risk-style bonuses</span>
              </span>
            </li>
            <li className="flex min-h-11 items-center gap-3 rounded-xl border border-white/5 bg-slate-900/40 px-4 py-2.5 backdrop-blur-sm sm:min-h-0 sm:inline-flex sm:rounded-lg sm:py-2">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-cyan-500/20 bg-cyan-500/10 text-cyan-400 sm:h-10 sm:w-10">
                <Users className="h-5 w-5" aria-hidden />
              </span>
              <span className="text-sm leading-snug text-slate-300">
                <span className="font-medium text-slate-100">Drop-in lobby</span>
                <span className="block text-xs text-slate-500">One URL, full sync</span>
              </span>
            </li>
          </ul>

          <div className="flex w-full flex-col items-center gap-3">
            <CreateRoomButton />
            <p className="max-w-sm text-center text-xs leading-relaxed text-slate-500">
              Share the room link — allies and rivals join the same table instantly.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

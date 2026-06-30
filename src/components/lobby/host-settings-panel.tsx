"use client";

import { motion } from "framer-motion";
import { ChevronDown, Settings2, Sparkles, Zap } from "lucide-react";
import type { GameLobbySettings } from "@/types/game-room";

type Props = {
  settings: GameLobbySettings;
  isHost: boolean;
  isConnectionOpen: boolean;
  panelOpen: boolean;
  onPanelOpenChange: (open: boolean) => void;
  onSetSettingsDraft: (
    updater: GameLobbySettings | ((s: GameLobbySettings) => GameLobbySettings)
  ) => void;
  sendLobbyGameSettings: (partial: Partial<GameLobbySettings>) => void;
  queueLobbyNumericSettings: (partial: Partial<GameLobbySettings>) => void;
};

/**
 * Match settings dashboard widget. The host edits a draft mirror of the server
 * snapshot; everyone sees the same values because the server echoes the
 * sanitised settings back into every subsequent snapshot.
 */
export function HostSettingsPanel({
  settings,
  isHost,
  isConnectionOpen,
  panelOpen,
  onPanelOpenChange,
  onSetSettingsDraft,
  sendLobbyGameSettings,
  queueLobbyNumericSettings,
}: Props) {
  const disabled = !isHost || !isConnectionOpen;

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: 0.12 }}
      className="relative overflow-hidden rounded-2xl border border-cyan-500/20 bg-gradient-to-br from-slate-900/85 via-slate-950/95 to-slate-900/70 shadow-[0_0_48px_-20px_rgba(34,211,238,0.18)] backdrop-blur-md lg:col-start-2 lg:row-start-2 lg:min-h-0 lg:self-start"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage: `linear-gradient(rgba(148,163,184,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.35) 1px, transparent 1px)`,
          backgroundSize: "24px 24px",
        }}
        aria-hidden
      />
      <details
        id="match-settings-panel"
        open={panelOpen}
        onToggle={(e) => onPanelOpenChange(e.currentTarget.open)}
        className="group/match relative open:[&_summary]:border-b open:[&_summary]:border-white/5"
      >
        <summary className="list-none cursor-pointer px-5 py-5 transition hover:bg-white/[0.02] md:px-6 md:py-6 [&::-webkit-details-marker]:hidden">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-cyan-200/90">
              Rules
            </span>
            <span className="text-xs font-medium text-slate-500">House rules</span>
          </div>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-cyan-500/25 bg-cyan-500/10 shadow-[inset_0_1px_0_0_rgba(34,211,238,0.12)]">
                <Settings2 className="h-6 w-6 text-cyan-300/90" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="match-settings-title"
                    className="text-lg font-semibold tracking-tight text-slate-50 md:text-base"
                  >
                    Match settings
                  </h2>
                  <ChevronDown
                    className="h-5 w-5 shrink-0 text-slate-500 transition-transform duration-200 group-open/match:rotate-180"
                    aria-hidden
                  />
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  {settings.startingArmiesPerPlayer} armies each · bonus wheel{" "}
                  {settings.bonusSpinsEnabled ? "on" : "off"}
                  {settings.bonusSpinsEnabled &&
                    ` · ${settings.territoriesPerSpinBonus} capture${
                      settings.territoriesPerSpinBonus === 1 ? "" : "s"
                    }/turn for spin`}
                  {" · "}
                  {settings.setupPlacementsPerTurn} setup action
                  {settings.setupPlacementsPerTurn === 1 ? "" : "s"}/turn
                  {" · "}
                  turbo attack default {settings.turboAttackByDefault ? "on" : "off"}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-row items-center gap-3 sm:pt-0.5">
              {isHost ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-200/95">
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
                    aria-hidden
                  />
                  You control
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full border border-slate-600/50 bg-slate-900/60 px-3 py-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
                  View only
                </span>
              )}
              <span className="hidden text-[11px] font-medium text-cyan-500/70 sm:inline md:hidden">Tap to expand</span>
            </div>
          </div>
        </summary>

        <div
          className={`relative flex flex-col gap-4 border-t border-white/5 px-5 py-5 md:px-6 md:py-6 ${
            !isHost ? "opacity-[0.92]" : ""
          }`}
        >
          <p className="max-w-2xl text-pretty text-sm leading-relaxed text-slate-400">
            Configure how this room plays before launch. Everyone sees the same values; only the host can change them.
          </p>

          {/* Bonus spins */}
          <div className="rounded-xl border border-white/10 bg-slate-950/40 p-4 shadow-inner shadow-black/25 md:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
              <div className="flex min-w-0 gap-3">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-fuchsia-500/12 text-fuchsia-300 ring-1 ring-fuchsia-500/20">
                  <Sparkles className="h-4 w-4" aria-hidden />
                </div>
                <div className="min-w-0 pt-0.5">
                  <p className="font-medium text-slate-100">Bonus wheel</p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-500">
                    Earn a spin phase next turn by capturing enough territories in one turn.
                  </p>
                </div>
              </div>
              <label className="relative inline-flex shrink-0 cursor-pointer items-center gap-3 self-start sm:pt-1">
                <span className="sr-only">Enable bonus spins</span>
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={settings.bonusSpinsEnabled}
                  disabled={disabled}
                  onChange={(e) => {
                    const v = e.target.checked;
                    onSetSettingsDraft((s) => ({ ...s, bonusSpinsEnabled: v }));
                    sendLobbyGameSettings({ bonusSpinsEnabled: v });
                  }}
                />
                <span
                  className="relative h-8 w-[3.25rem] shrink-0 rounded-full border border-white/10 bg-slate-800/90 transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-fuchsia-500/55 peer-disabled:cursor-not-allowed peer-disabled:opacity-50 peer-checked:border-fuchsia-400/45 peer-checked:bg-fuchsia-600/90 peer-checked:[&>span]:translate-x-[1.25rem]"
                  aria-hidden
                >
                  <span className="pointer-events-none absolute left-0.5 top-0.5 block h-7 w-7 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out" />
                </span>
                <span className="min-w-[2rem] text-sm font-medium text-slate-300 tabular-nums" aria-hidden>
                  {settings.bonusSpinsEnabled ? "On" : "Off"}
                </span>
              </label>
            </div>

            {settings.bonusSpinsEnabled && (
              <div className="mt-5 border-t border-white/10 pt-5" role="group" aria-labelledby="spin-threshold-label">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                  <div className="min-w-0 flex-1">
                    <p id="spin-threshold-label" className="text-sm font-medium text-slate-200">
                      Captures needed per turn
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-500">
                      How many territories you must capture in a single turn to unlock the bonus wheel for your next
                      turn.
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5 sm:justify-end">
                    <label htmlFor="spin-threshold" className="sr-only">
                      Captures per spin bonus (1 to 10)
                    </label>
                    <input
                      id="spin-threshold"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={10}
                      aria-describedby="spin-threshold-hint"
                      className="h-11 w-[4.75rem] shrink-0 rounded-lg border border-white/12 bg-slate-900/90 px-2 text-center font-mono text-base tabular-nums text-slate-100 shadow-inner shadow-black/30 transition focus-visible:border-fuchsia-500/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-500/30 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
                      value={settings.territoriesPerSpinBonus}
                      disabled={disabled}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        const n = Number.isFinite(v) ? Math.min(10, Math.max(1, v)) : 1;
                        onSetSettingsDraft((s) => ({ ...s, territoriesPerSpinBonus: n }));
                        queueLobbyNumericSettings({ territoriesPerSpinBonus: n });
                      }}
                    />
                    <span id="spin-threshold-hint" className="text-xs tabular-nums text-slate-500">
                      1–10
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Turbo attack default */}
          <div className="rounded-xl border border-white/10 bg-slate-950/40 p-4 shadow-inner shadow-black/25 md:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
              <div className="flex min-w-0 gap-3">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-300 ring-1 ring-emerald-500/20">
                  <Zap className="h-4 w-4" aria-hidden />
                </div>
                <div className="min-w-0 pt-0.5">
                  <p className="font-medium text-slate-100">Turbo attack default</p>
                  <p className="mt-1 text-sm leading-relaxed text-slate-500">
                    When on, attacks start in turbo (multi-roll) mode; turn off so everyone starts in classic
                    single-roll until they enable turbo in the HUD.
                  </p>
                </div>
              </div>
              <label className="relative inline-flex shrink-0 cursor-pointer items-center gap-3 self-start sm:pt-1">
                <span className="sr-only">Turbo attack on by default</span>
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={settings.turboAttackByDefault}
                  disabled={disabled}
                  onChange={(e) => {
                    const v = e.target.checked;
                    onSetSettingsDraft((s) => ({ ...s, turboAttackByDefault: v }));
                    sendLobbyGameSettings({ turboAttackByDefault: v });
                  }}
                />
                <span
                  className="relative h-8 w-[3.25rem] shrink-0 rounded-full border border-white/10 bg-slate-800/90 transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-emerald-500/55 peer-disabled:cursor-not-allowed peer-disabled:opacity-50 peer-checked:border-emerald-400/45 peer-checked:bg-emerald-600/90 peer-checked:[&>span]:translate-x-[1.25rem]"
                  aria-hidden
                >
                  <span className="pointer-events-none absolute left-0.5 top-0.5 block h-7 w-7 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out" />
                </span>
                <span className="min-w-[2rem] text-sm font-medium text-slate-300 tabular-nums" aria-hidden>
                  {settings.turboAttackByDefault ? "On" : "Off"}
                </span>
              </label>
            </div>
          </div>

          {/* Starting armies + tip */}
          <div className="grid gap-4 md:grid-cols-2 md:items-stretch">
            <div className="flex min-h-0 flex-col rounded-xl border border-white/10 bg-slate-950/40 p-4 shadow-inner shadow-black/25 md:p-5">
              <p className="text-sm font-medium text-slate-200" id="starting-armies-label">
                Starting armies (each player)
              </p>
              <p className="mt-1 flex-1 text-sm leading-relaxed text-slate-500">
                Total armies each player places during setup claim and deploy.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-white/5 pt-4">
                <label htmlFor="starting-armies" className="sr-only">
                  Starting armies per player, 1 to 99
                </label>
                <input
                  id="starting-armies"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={99}
                  aria-labelledby="starting-armies-label"
                  aria-describedby="starting-armies-hint"
                  className="h-11 w-[4.75rem] rounded-lg border border-white/12 bg-slate-900/90 px-2 text-center font-mono text-base tabular-nums text-slate-100 shadow-inner shadow-black/30 transition focus-visible:border-cyan-500/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-50 md:text-lg"
                  value={settings.startingArmiesPerPlayer}
                  disabled={disabled}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    const n = Number.isFinite(v) ? Math.min(99, Math.max(1, v)) : 8;
                    onSetSettingsDraft((s) => ({ ...s, startingArmiesPerPlayer: n }));
                    queueLobbyNumericSettings({ startingArmiesPerPlayer: n });
                  }}
                />
                <p id="starting-armies-hint" className="text-xs leading-snug text-slate-500">
                  Range 1–99 · affects setup length
                </p>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-slate-600 md:hidden">
                Tip: lower counts speed up claims; higher counts allow heavier opening stacks.
              </p>
            </div>

            <aside className="hidden min-h-0 flex-col rounded-xl border border-white/10 bg-slate-950/40 p-4 shadow-inner shadow-black/25 md:flex md:p-5">
              <p className="text-sm font-medium text-slate-200">Tip</p>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-500">
                Lower army counts speed up the claim phase; higher counts allow heavier opening stacks. Align with your
                squad’s preferred pace.
              </p>
            </aside>
          </div>

          <details className="group/adv overflow-hidden rounded-xl border border-white/10 bg-slate-950/40 shadow-inner shadow-black/25 open:border-white/15">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 text-left transition hover:bg-white/[0.04] md:px-5 [&::-webkit-details-marker]:hidden">
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-800/90 text-slate-400 ring-1 ring-white/10">
                  <ChevronDown
                    className="h-4 w-4 transition-transform duration-200 group-open/adv:rotate-180"
                    aria-hidden
                  />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-100">Advanced</span>
                  <span className="mt-0.5 block text-xs leading-snug text-slate-500">Setup claim pacing (optional)</span>
                </span>
              </span>
            </summary>
            <div className="border-t border-white/10 px-4 pb-5 pt-4 md:px-5">
              <label htmlFor="placements-per-round" className="text-sm font-medium text-slate-200">
                Placements per setup round
              </label>
              <p className="mt-1 text-sm leading-relaxed text-slate-500">
                How many placement actions a player may take during setup claim before the turn passes to the next
                player.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <input
                  id="placements-per-round"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={10}
                  aria-describedby="placements-hint"
                  className="h-11 w-[4.75rem] rounded-lg border border-white/12 bg-slate-900/90 px-2 text-center font-mono text-base tabular-nums text-slate-100 shadow-inner shadow-black/30 transition focus-visible:border-slate-400/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/10 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
                  value={settings.setupPlacementsPerTurn}
                  disabled={disabled}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    const n = Number.isFinite(v) ? Math.min(10, Math.max(1, v)) : 1;
                    onSetSettingsDraft((s) => ({ ...s, setupPlacementsPerTurn: n }));
                    queueLobbyNumericSettings({ setupPlacementsPerTurn: n });
                  }}
                />
                <p id="placements-hint" className="text-xs leading-snug text-slate-500">
                  1–10 · default 1 is classic Risk-style turns
                </p>
              </div>
            </div>
          </details>
        </div>
      </details>
    </motion.section>
  );
}

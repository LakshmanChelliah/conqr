"use client";

import { motion } from "framer-motion";
import { ChevronDown, Dices, Eye, Layers, Settings2, Sparkles, Target, Zap } from "lucide-react";
import type { CardSetMode, GameLobbySettings, WinCondition } from "@/types/game-room";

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
      className="parchment-surface-strong relative overflow-hidden rounded-2xl lg:col-start-2 lg:row-start-2 lg:min-h-0 lg:self-start"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.18]"
        style={{
          backgroundImage: `radial-gradient(circle at 15% 30%, rgba(160, 116, 24, 0.18) 0px, transparent 35%), radial-gradient(circle at 85% 75%, rgba(110, 60, 22, 0.18) 0px, transparent 30%)`,
        }}
        aria-hidden
      />
      <details
        id="match-settings-panel"
        open={panelOpen}
        onToggle={(e) => onPanelOpenChange(e.currentTarget.open)}
        className="group/match relative open:[&_summary]:border-b open:[&_summary]:border-[color:var(--paper-stroke)]"
      >
        <summary className="list-none cursor-pointer px-5 py-5 transition hover:bg-[color:var(--parchment-inset)]/40 md:px-6 md:py-6 [&::-webkit-details-marker]:hidden">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-md border border-[color:var(--paper-stroke)] bg-[color:var(--wax-gold)]/15 px-2 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-[color:var(--wax-gold)]">
              Rules
            </span>
            <span className="text-xs font-medium text-[color:var(--ink-faint)]">House rules</span>
          </div>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--wax-gold)]/15 shadow-[inset_0_1px_0_0_rgba(255,246,220,0.5)]">
                <Settings2 className="h-6 w-6 text-[color:var(--wax-gold)]" aria-hidden />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="match-settings-title"
                    className="display-serif text-xl font-semibold tracking-tight text-[color:var(--ink-strong)] md:text-lg"
                  >
                    Match settings
                  </h2>
                  <ChevronDown
                    className="h-5 w-5 shrink-0 text-[color:var(--ink-faint)] transition-transform duration-200 group-open/match:rotate-180"
                    aria-hidden
                  />
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[color:var(--ink-faint)]">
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
                  {" · "}
                  threat rings {settings.showThreatIndicators ? "on" : "off"}
                  {" · "}
                  cards {settings.cardsEnabled ? settings.cardSetMode : "off"}
                  {" · "}
                  {settings.winCondition === "missions" ? "missions" : "domination"} win
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-row items-center gap-3 sm:pt-0.5">
              {isHost ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--wax-emerald)]/45 bg-[color:var(--wax-emerald)]/15 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-[color:var(--wax-emerald)]">
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-[color:var(--wax-emerald)] shadow-[0_0_8px_rgba(44,107,58,0.6)]"
                    aria-hidden
                  />
                  You control
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/80 px-3 py-1.5 text-xs font-medium uppercase tracking-wide text-[color:var(--ink-faint)]">
                  View only
                </span>
              )}
              <span className="hidden text-[11px] font-medium text-[color:var(--wax-red)] sm:inline md:hidden">Tap to expand</span>
            </div>
          </div>
        </summary>

        <div
          className={`relative flex flex-col gap-4 border-t border-[color:var(--paper-stroke)] px-5 py-5 md:px-6 md:py-6 ${
            !isHost ? "opacity-[0.92]" : ""
          }`}
        >
          <p className="max-w-2xl text-pretty text-sm leading-relaxed text-[color:var(--ink-faint)]">
            Configure how this room plays before launch. Everyone sees the same values; only the host can change them.
          </p>

          {/* Bonus spins */}
          <div className="parchment-inset-card rounded-xl p-4 md:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
              <div className="flex min-w-0 gap-3">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[color:var(--wax-red)]/12 text-[color:var(--wax-red)] ring-1 ring-[color:var(--wax-red)]/30">
                  <Sparkles className="h-4 w-4" aria-hidden />
                </div>
                <div className="min-w-0 pt-0.5">
                  <p className="font-medium text-[color:var(--ink-strong)]">Bonus wheel</p>
                  <p className="mt-1 text-sm leading-relaxed text-[color:var(--ink-faint)]">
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
                  className="relative h-8 w-[3.25rem] shrink-0 rounded-full border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)] transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[color:var(--wax-gold)] peer-disabled:cursor-not-allowed peer-disabled:opacity-50 peer-checked:border-[color:var(--wax-red)] peer-checked:bg-[color:var(--wax-red)] peer-checked:[&>span]:translate-x-[1.25rem]"
                  aria-hidden
                >
                  <span className="pointer-events-none absolute left-0.5 top-0.5 block h-7 w-7 rounded-full bg-[color:var(--parchment-bg)] shadow-sm transition-transform duration-200 ease-out border border-[color:var(--paper-stroke)]" />
                </span>
                <span className="min-w-[2rem] text-sm font-medium text-[color:var(--ink-strong)] tabular-nums" aria-hidden>
                  {settings.bonusSpinsEnabled ? "On" : "Off"}
                </span>
              </label>
            </div>

            {settings.bonusSpinsEnabled && (
              <div className="mt-5 border-t border-[color:var(--paper-stroke)] pt-5" role="group" aria-labelledby="spin-threshold-label">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
                  <div className="min-w-0 flex-1">
                    <p id="spin-threshold-label" className="text-sm font-medium text-[color:var(--ink-strong)]">
                      Captures needed per turn
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-[color:var(--ink-faint)]">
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
                      className="h-11 w-[4.75rem] shrink-0 rounded-lg border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-bg)] px-2 text-center font-mono text-base tabular-nums text-[color:var(--ink-strong)] shadow-inner shadow-[color:var(--paper-shadow)] transition focus-visible:border-[color:var(--wax-red)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--wax-red)]/30 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
                      value={settings.territoriesPerSpinBonus}
                      disabled={disabled}
                      onChange={(e) => {
                        const v = parseInt(e.target.value, 10);
                        const n = Number.isFinite(v) ? Math.min(10, Math.max(1, v)) : 1;
                        onSetSettingsDraft((s) => ({ ...s, territoriesPerSpinBonus: n }));
                        queueLobbyNumericSettings({ territoriesPerSpinBonus: n });
                      }}
                    />
                    <span id="spin-threshold-hint" className="text-xs tabular-nums text-[color:var(--ink-faint)]">
                      1–10
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Turbo attack default */}
          <div className="parchment-inset-card rounded-xl p-4 md:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
              <div className="flex min-w-0 gap-3">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[color:var(--wax-emerald)]/12 text-[color:var(--wax-emerald)] ring-1 ring-[color:var(--wax-emerald)]/30">
                  <Zap className="h-4 w-4" aria-hidden />
                </div>
                <div className="min-w-0 pt-0.5">
                  <p className="font-medium text-[color:var(--ink-strong)]">Turbo attack default</p>
                  <p className="mt-1 text-sm leading-relaxed text-[color:var(--ink-faint)]">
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
                  className="relative h-8 w-[3.25rem] shrink-0 rounded-full border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)] transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[color:var(--wax-gold)] peer-disabled:cursor-not-allowed peer-disabled:opacity-50 peer-checked:border-[color:var(--wax-emerald)] peer-checked:bg-[color:var(--wax-emerald)] peer-checked:[&>span]:translate-x-[1.25rem]"
                  aria-hidden
                >
                  <span className="pointer-events-none absolute left-0.5 top-0.5 block h-7 w-7 rounded-full bg-[color:var(--parchment-bg)] shadow-sm transition-transform duration-200 ease-out border border-[color:var(--paper-stroke)]" />
                </span>
                <span className="min-w-[2rem] text-sm font-medium text-[color:var(--ink-strong)] tabular-nums" aria-hidden>
                  {settings.turboAttackByDefault ? "On" : "Off"}
                </span>
              </label>
            </div>
          </div>

          {/* Threat indicators (opt-in) */}
          <div className="parchment-inset-card rounded-xl p-4 md:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
              <div className="flex min-w-0 gap-3">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[color:var(--wax-red)]/12 text-[color:var(--wax-red)] ring-1 ring-[color:var(--wax-red)]/30">
                  <Eye className="h-4 w-4" aria-hidden />
                </div>
                <div className="min-w-0 pt-0.5">
                  <p className="font-medium text-[color:var(--ink-strong)]">Threat indicators</p>
                  <p className="mt-1 text-sm leading-relaxed text-[color:var(--ink-faint)]">
                    Pulse a faint red ring on your border regions when an adjacent enemy outsizes you by 2+ armies.
                    Pure UX; the engine is unchanged.
                  </p>
                </div>
              </div>
              <label className="relative inline-flex shrink-0 cursor-pointer items-center gap-3 self-start sm:pt-1">
                <span className="sr-only">Show threat indicators on the map</span>
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={settings.showThreatIndicators}
                  disabled={disabled}
                  onChange={(e) => {
                    const v = e.target.checked;
                    onSetSettingsDraft((s) => ({ ...s, showThreatIndicators: v }));
                    sendLobbyGameSettings({ showThreatIndicators: v });
                  }}
                />
                <span
                  className="relative h-8 w-[3.25rem] shrink-0 rounded-full border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)] transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[color:var(--wax-gold)] peer-disabled:cursor-not-allowed peer-disabled:opacity-50 peer-checked:border-[color:var(--wax-red)] peer-checked:bg-[color:var(--wax-red)] peer-checked:[&>span]:translate-x-[1.25rem]"
                  aria-hidden
                >
                  <span className="pointer-events-none absolute left-0.5 top-0.5 block h-7 w-7 rounded-full bg-[color:var(--parchment-bg)] shadow-sm transition-transform duration-200 ease-out border border-[color:var(--paper-stroke)]" />
                </span>
                <span className="min-w-[2rem] text-sm font-medium text-[color:var(--ink-strong)] tabular-nums" aria-hidden>
                  {settings.showThreatIndicators ? "On" : "Off"}
                </span>
              </label>
            </div>
          </div>

          {/* Risk cards */}
          <div className="parchment-inset-card rounded-xl p-4 md:p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
              <div className="flex min-w-0 gap-3">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[color:var(--wax-gold)]/12 text-[color:var(--wax-gold)] ring-1 ring-[color:var(--wax-gold)]/30">
                  <Layers className="h-4 w-4" aria-hidden />
                </div>
                <div className="min-w-0 pt-0.5">
                  <p className="font-medium text-[color:var(--ink-strong)]">Risk cards</p>
                  <p className="mt-1 text-sm leading-relaxed text-[color:var(--ink-faint)]">
                    Capture any region during attack to earn a card. Trade sets of 3 during reinforce for bonus
                    troops. Forced trade at 5+ cards.
                  </p>
                </div>
              </div>
              <label className="relative inline-flex shrink-0 cursor-pointer items-center gap-3 self-start sm:pt-1">
                <span className="sr-only">Enable Risk cards</span>
                <input
                  type="checkbox"
                  className="peer sr-only"
                  checked={settings.cardsEnabled}
                  disabled={disabled}
                  onChange={(e) => {
                    const v = e.target.checked;
                    onSetSettingsDraft((s) => ({ ...s, cardsEnabled: v }));
                    sendLobbyGameSettings({ cardsEnabled: v });
                  }}
                />
                <span
                  className="relative h-8 w-[3.25rem] shrink-0 rounded-full border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)] transition-colors peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[color:var(--wax-gold)] peer-disabled:cursor-not-allowed peer-disabled:opacity-50 peer-checked:border-[color:var(--wax-gold)] peer-checked:bg-[color:var(--wax-gold)] peer-checked:[&>span]:translate-x-[1.25rem]"
                  aria-hidden
                >
                  <span className="pointer-events-none absolute left-0.5 top-0.5 block h-7 w-7 rounded-full bg-[color:var(--parchment-bg)] shadow-sm transition-transform duration-200 ease-out border border-[color:var(--paper-stroke)]" />
                </span>
                <span className="min-w-[2rem] text-sm font-medium text-[color:var(--ink-strong)] tabular-nums" aria-hidden>
                  {settings.cardsEnabled ? "On" : "Off"}
                </span>
              </label>
            </div>

            {settings.cardsEnabled && (
              <div className="mt-5 border-t border-[color:var(--paper-stroke)] pt-5">
                <p id="card-set-mode-label" className="text-sm font-medium text-[color:var(--ink-strong)]">
                  Set bonus schedule
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[color:var(--ink-faint)]">
                  <span className="font-mono text-[color:var(--ink-strong)]">classic</span> ramps 4 → 6 → 8 → 10 → 12 → 15 → +5 each set.{" "}
                  <span className="font-mono text-[color:var(--ink-strong)]">fixed</span> always grants 8 (mission style).
                </p>
                <div
                  role="radiogroup"
                  aria-labelledby="card-set-mode-label"
                  className="mt-4 inline-flex rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-bg)] p-1"
                >
                  {(["classic", "fixed"] as const satisfies ReadonlyArray<CardSetMode>).map((mode) => {
                    const checked = settings.cardSetMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        disabled={disabled}
                        onClick={() => {
                          onSetSettingsDraft((s) => ({ ...s, cardSetMode: mode }));
                          sendLobbyGameSettings({ cardSetMode: mode });
                        }}
                        className={`min-h-10 rounded-lg px-3.5 font-mono text-xs font-semibold uppercase tracking-wider transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] disabled:cursor-not-allowed disabled:opacity-50 ${
                          checked
                            ? "bg-[color:var(--wax-gold)] text-[color:var(--parchment-bg)] shadow-sm"
                            : "text-[color:var(--ink-faint)] hover:bg-[color:var(--parchment-inset)]"
                        }`}
                      >
                        {mode}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Win condition */}
          <div className="parchment-inset-card rounded-xl p-4 md:p-5">
            <div className="flex min-w-0 gap-3">
              <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[color:var(--wax-emerald)]/12 text-[color:var(--wax-emerald)] ring-1 ring-[color:var(--wax-emerald)]/30">
                <Target className="h-4 w-4" aria-hidden />
              </div>
              <div className="min-w-0 pt-0.5">
                <p id="win-condition-label" className="font-medium text-[color:var(--ink-strong)]">
                  Win condition
                </p>
                <p className="mt-1 text-sm leading-relaxed text-[color:var(--ink-faint)]">
                  <span className="font-mono text-[color:var(--ink-strong)]">domination</span> requires every territory.{" "}
                  <span className="font-mono text-[color:var(--ink-strong)]">missions</span> deals private orders at
                  start — first to fulfil theirs wins.
                </p>
              </div>
            </div>
            <div
              role="radiogroup"
              aria-labelledby="win-condition-label"
              className="mt-4 inline-flex rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-bg)] p-1"
            >
              {(["domination", "missions"] as const satisfies ReadonlyArray<WinCondition>).map((mode) => {
                const checked = settings.winCondition === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    disabled={disabled}
                    onClick={() => {
                      onSetSettingsDraft((s) => ({ ...s, winCondition: mode }));
                      sendLobbyGameSettings({ winCondition: mode });
                    }}
                    className={`min-h-10 rounded-lg px-3.5 font-mono text-xs font-semibold uppercase tracking-wider transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] disabled:cursor-not-allowed disabled:opacity-50 ${
                      checked
                        ? "bg-[color:var(--wax-emerald)] text-[color:var(--parchment-bg)] shadow-sm"
                        : "text-[color:var(--ink-faint)] hover:bg-[color:var(--parchment-inset)]"
                    }`}
                  >
                    {mode}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Starting armies + tip */}
          <div className="grid gap-4 md:grid-cols-2 md:items-stretch">
            <div className="flex min-h-0 flex-col parchment-inset-card rounded-xl p-4 md:p-5">
              <p className="text-sm font-medium text-[color:var(--ink-strong)]" id="starting-armies-label">
                Starting armies (each player)
              </p>
              <p className="mt-1 flex-1 text-sm leading-relaxed text-[color:var(--ink-faint)]">
                Total armies each player places during setup claim and deploy.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[color:var(--paper-stroke)] pt-4">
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
                  className="h-11 w-[4.75rem] rounded-lg border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-bg)] px-2 text-center font-mono text-base tabular-nums text-[color:var(--ink-strong)] shadow-inner shadow-[color:var(--paper-shadow)] transition focus-visible:border-[color:var(--wax-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--wax-gold)]/30 disabled:cursor-not-allowed disabled:opacity-50 md:text-lg"
                  value={settings.startingArmiesPerPlayer}
                  disabled={disabled}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    const n = Number.isFinite(v) ? Math.min(99, Math.max(1, v)) : 8;
                    onSetSettingsDraft((s) => ({ ...s, startingArmiesPerPlayer: n }));
                    queueLobbyNumericSettings({ startingArmiesPerPlayer: n });
                  }}
                />
                <p id="starting-armies-hint" className="text-xs leading-snug text-[color:var(--ink-faint)]">
                  Range 1–99 · affects setup length
                </p>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-[color:var(--ink-mist)] md:hidden">
                Tip: lower counts speed up claims; higher counts allow heavier opening stacks.
              </p>
            </div>

            <aside className="parchment-inset-card hidden min-h-0 flex-col rounded-xl p-4 md:flex md:p-5">
              <p className="text-sm font-medium text-[color:var(--ink-strong)]">Tip</p>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-[color:var(--ink-faint)]">
                Lower army counts speed up the claim phase; higher counts allow heavier opening stacks. Align with your
                squad’s preferred pace.
              </p>
            </aside>
          </div>

          <details className="group/adv overflow-hidden rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/60 open:border-[color:var(--ink-mist)]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 text-left transition hover:bg-[color:var(--parchment-deep)]/40 md:px-5 [&::-webkit-details-marker]:hidden">
              <span className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[color:var(--parchment-deep)] text-[color:var(--ink-faint)] ring-1 ring-[color:var(--paper-stroke)]">
                  <ChevronDown
                    className="h-4 w-4 transition-transform duration-200 group-open/adv:rotate-180"
                    aria-hidden
                  />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-[color:var(--ink-strong)]">Advanced</span>
                  <span className="mt-0.5 block text-xs leading-snug text-[color:var(--ink-faint)]">Setup claim pacing (optional)</span>
                </span>
              </span>
            </summary>
            <div className="border-t border-[color:var(--paper-stroke)] px-4 pb-5 pt-4 md:px-5">
              <label htmlFor="placements-per-round" className="text-sm font-medium text-[color:var(--ink-strong)]">
                Placements per setup round
              </label>
              <p className="mt-1 text-sm leading-relaxed text-[color:var(--ink-faint)]">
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
                  className="h-11 w-[4.75rem] rounded-lg border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-bg)] px-2 text-center font-mono text-base tabular-nums text-[color:var(--ink-strong)] shadow-inner shadow-[color:var(--paper-shadow)] transition focus-visible:border-[color:var(--wax-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--wax-gold)]/25 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
                  value={settings.setupPlacementsPerTurn}
                  disabled={disabled}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    const n = Number.isFinite(v) ? Math.min(10, Math.max(1, v)) : 1;
                    onSetSettingsDraft((s) => ({ ...s, setupPlacementsPerTurn: n }));
                    queueLobbyNumericSettings({ setupPlacementsPerTurn: n });
                  }}
                />
                <p id="placements-hint" className="text-xs leading-snug text-[color:var(--ink-faint)]">
                  1–10 · default 1 is classic Risk-style turns
                </p>
              </div>

              <div className="mt-6 border-t border-[color:var(--paper-stroke)] pt-5">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[color:var(--wax-gold)]/12 text-[color:var(--wax-gold)] ring-1 ring-[color:var(--wax-gold)]/30">
                    <Dices className="h-4 w-4" aria-hidden />
                  </div>
                  <div className="min-w-0 pt-0.5">
                    <label htmlFor="match-seed" className="block text-sm font-medium text-[color:var(--ink-strong)]">
                      Match seed (optional)
                    </label>
                    <p className="mt-1 text-sm leading-relaxed text-[color:var(--ink-faint)]">
                      A word or phrase that locks dice, card shuffles, missions, and bot decisions to the same plays.
                      Leave blank for a random match. Use the same seed to replay a known good (or memorable) game.
                    </p>
                    <input
                      id="match-seed"
                      type="text"
                      maxLength={48}
                      placeholder="e.g. spring-of-72"
                      autoComplete="off"
                      spellCheck={false}
                      aria-describedby="match-seed-hint"
                      className="mt-3 h-11 w-full rounded-lg border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-bg)] px-3 font-mono text-sm tabular-nums text-[color:var(--ink-strong)] shadow-inner shadow-[color:var(--paper-shadow)] transition focus-visible:border-[color:var(--wax-gold)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--wax-gold)]/30 disabled:cursor-not-allowed disabled:opacity-50"
                      value={settings.matchSeed ?? ""}
                      disabled={disabled}
                      onChange={(e) => {
                        const v = e.target.value.slice(0, 48);
                        onSetSettingsDraft((s) => ({ ...s, matchSeed: v }));
                        queueLobbyNumericSettings({ matchSeed: v });
                      }}
                    />
                    <p id="match-seed-hint" className="mt-2 text-xs leading-snug text-[color:var(--ink-mist)]">
                      Up to 48 chars. After a match ends you can copy the seed from the post-match screen to replay it.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </details>
        </div>
      </details>
    </motion.section>
  );
}

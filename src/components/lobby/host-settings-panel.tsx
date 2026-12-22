"use client";

import { ChevronDown } from "lucide-react";
import { ChoiceRow, SettingRow, Stepper, Switch } from "@/components/lobby/setting-controls";
import type { GameLobbySettings } from "@/types/game-room";

type Props = {
  settings: GameLobbySettings;
  isHost: boolean;
  isConnectionOpen: boolean;
  panelOpen: boolean;
  onPanelOpenChange: (open: boolean) => void;
  onSetSettingsDraft: (updater: (s: GameLobbySettings) => GameLobbySettings) => void;
  sendLobbyGameSettings: (partial: Partial<GameLobbySettings>) => void;
  queueLobbyNumericSettings: (partial: Partial<GameLobbySettings>) => void;
};

/**
 * House rules. The host edits a draft that mirrors the server snapshot; everyone
 * sees the same values because the server echoes the sanitised settings back.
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
  const change = (partial: Partial<GameLobbySettings>) => {
    onSetSettingsDraft((s) => ({ ...s, ...partial }));
    sendLobbyGameSettings(partial);
  };
  /** Typed and stepped values are batched so holding a button does not flood the room. */
  const changeSlowly = (partial: Partial<GameLobbySettings>) => {
    onSetSettingsDraft((s) => ({ ...s, ...partial }));
    queueLobbyNumericSettings(partial);
  };

  return (
    <section className="parchment-surface rounded-3xl">
      <h2>
        <button
          type="button"
          aria-expanded={panelOpen}
          aria-controls="house-rules"
          onClick={() => onPanelOpenChange(!panelOpen)}
          className="flex w-full items-center justify-between gap-4 rounded-3xl p-5 text-left md:px-6"
        >
          <span className="min-w-0">
            <span className="font-display block text-2xl text-ink-strong">House rules</span>
            <span className="mt-1 block text-ink-faint">
              {settings.winCondition === "missions" ? "Secret missions" : "Take every region"},{" "}
              {settings.startingArmiesPerPlayer} starting armies, cards {settings.cardsEnabled ? "on" : "off"}
            </span>
          </span>
          <ChevronDown
            className={`h-6 w-6 shrink-0 text-ink-faint transition-transform ${panelOpen ? "rotate-180" : ""}`}
            aria-hidden
          />
        </button>
      </h2>

      {panelOpen && (
        <div id="house-rules" className="px-5 pb-5 md:px-6">
          {!isHost && <p className="pb-2 font-bold text-ink-faint">Only the host can change these.</p>}
          <div className="divide-y-2 divide-card-muted border-t-2 border-card-muted">
            <SettingRow
              title="How to win"
              hint={
                settings.winCondition === "missions"
                  ? "Everyone gets a secret mission. First to finish theirs wins."
                  : "Last player holding the world wins."
              }
            >
              <ChoiceRow
                label="How to win"
                value={settings.winCondition}
                options={[
                  { id: "domination", label: "World" },
                  { id: "missions", label: "Missions" },
                ]}
                disabled={disabled}
                onChange={(winCondition) => change({ winCondition })}
              />
            </SettingRow>
            <SettingRow title="Starting armies" hint="Fewer means a quicker setup.">
              <Stepper
                label="starting armies"
                value={settings.startingArmiesPerPlayer}
                min={1}
                max={99}
                disabled={disabled}
                onChange={(startingArmiesPerPlayer) => changeSlowly({ startingArmiesPerPlayer })}
              />
            </SettingRow>
            <SettingRow title="Setup moves per turn" hint="Pieces you place before the next player goes.">
              <Stepper
                label="setup moves per turn"
                value={settings.setupPlacementsPerTurn}
                min={1}
                max={10}
                disabled={disabled}
                onChange={(setupPlacementsPerTurn) => changeSlowly({ setupPlacementsPerTurn })}
              />
            </SettingRow>
            <SettingRow title="Cards" hint="Capture a region to earn one. Trade three for extra armies.">
              <Switch
                label="Cards"
                checked={settings.cardsEnabled}
                disabled={disabled}
                onChange={(cardsEnabled) => change({ cardsEnabled })}
              />
            </SettingRow>
            {settings.cardsEnabled && (
              <SettingRow
                title="Card value"
                hint={settings.cardSetMode === "fixed" ? "Every set is worth 8 armies." : "Sets start at 4 armies and keep climbing."}
              >
                <ChoiceRow
                  label="Card value"
                  value={settings.cardSetMode}
                  options={[
                    { id: "classic", label: "Climbing" },
                    { id: "fixed", label: "Always 8" },
                  ]}
                  disabled={disabled}
                  onChange={(cardSetMode) => change({ cardSetMode })}
                />
              </SettingRow>
            )}
            <SettingRow title="Bonus wheel" hint="Capture enough in one turn and spin for a bonus on your next.">
              <Switch
                label="Bonus wheel"
                checked={settings.bonusSpinsEnabled}
                disabled={disabled}
                onChange={(bonusSpinsEnabled) => change({ bonusSpinsEnabled })}
              />
            </SettingRow>
            {settings.bonusSpinsEnabled && (
              <SettingRow title="Captures for a spin" hint="In a single turn.">
                <Stepper
                  label="captures for a spin"
                  value={settings.territoriesPerSpinBonus}
                  min={1}
                  max={10}
                  disabled={disabled}
                  onChange={(territoriesPerSpinBonus) => changeSlowly({ territoriesPerSpinBonus })}
                />
              </SettingRow>
            )}
            <SettingRow title="Keep rolling" hint="Attacks roll until someone wins. Players can switch it off for themselves.">
              <Switch
                label="Keep rolling"
                checked={settings.turboAttackByDefault}
                disabled={disabled}
                onChange={(turboAttackByDefault) => change({ turboAttackByDefault })}
              />
            </SettingRow>
            <SettingRow title="Danger rings" hint="Mark your regions that sit next to a much bigger enemy.">
              <Switch
                label="Danger rings"
                checked={settings.showThreatIndicators}
                disabled={disabled}
                onChange={(showThreatIndicators) => change({ showThreatIndicators })}
              />
            </SettingRow>
            <div className="pt-3.5">
              <label htmlFor="match-seed" className="font-extrabold text-ink-strong">
                Replay code
              </label>
              <p id="match-seed-hint" className="text-[0.9375rem] leading-snug text-ink-faint">
                Paste the code from an earlier match to get the same dice and cards. Leave it empty for a new game.
              </p>
              <input
                id="match-seed"
                type="text"
                maxLength={48}
                autoComplete="off"
                spellCheck={false}
                aria-describedby="match-seed-hint"
                className="field mt-2"
                value={settings.matchSeed ?? ""}
                disabled={disabled}
                onChange={(e) => changeSlowly({ matchSeed: e.target.value.slice(0, 48) })}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

"use client";

import { Crosshair, Flag, Gauge, HelpCircle, SkipForward, Swords } from "lucide-react";
import { CONTINENT_DISPLAY_NAME, type ContinentId } from "@/data/risk-board";
import { EmoteButton } from "@/components/emote-button";
import { LastActionRibbon } from "@/components/last-action-ribbon";
import { ReinforcementSpinWheel } from "@/components/reinforcement-spin-wheel";
import { SpinBonusCaptureHud } from "@/components/RiskBoardMap";
import type { ClientToServerMessage, EmoteId, RoomSnapshot } from "@/types/game-room";

type Props = {
  snapshot: RoomSnapshot;
  myPlayerIndex: number | null;
  send: (msg: ClientToServerMessage) => void;
  fortifyAmount: number;
  onFortifyAmountChange: (n: number) => void;
  /** Max armies movable from fortify source (source.armies - 1); 0 = cannot move. */
  fortifyMax: number;
  fortifyFromId: string | null;
  attackUseTurbo: boolean;
  onAttackUseTurboChange: (v: boolean) => void;
  /** Lifted from parent so HUD can mount in mobile dock without losing state. */
  captureArmies: number;
  onCaptureArmiesChange: (n: number) => void;
  /** When true, omit chrome/header: used inside `MobileBattleDock`. */
  embedded?: boolean;
  /** Mobile uses a centered troop dialog for capture commitment instead of inline controls. */
  suppressCaptureControls?: boolean;
  /** Mobile uses a centered troop dialog for fortify amount instead of inline controls. */
  suppressFortifyControls?: boolean;
  /** Fullscreen mobile shows phase advance outside the collapsible dock. */
  suppressPhaseAdvanceControls?: boolean;
  /** When provided, shows the emote button; consumer rate-limits server-side. */
  onSendEmote?: (emoteId: EmoteId) => void;
  /** When provided, shows a "?" button that re-opens the first-run tutorial overlay. */
  onOpenTutorial?: () => void;
};

const phaseLabel: Record<string, string> = {
  lobby: "Lobby",
  setupClaim: "Setup: place armies",
  setupDeploy: "Placing Troops",
  playing: "Operations",
  ended: "Mission complete",
};

export function GameHUD({
  snapshot,
  myPlayerIndex,
  send,
  fortifyAmount,
  onFortifyAmountChange,
  fortifyMax,
  fortifyFromId,
  attackUseTurbo,
  onAttackUseTurboChange,
  captureArmies,
  onCaptureArmiesChange,
  embedded = false,
  suppressCaptureControls = false,
  suppressFortifyControls = false,
  suppressPhaseAdvanceControls = false,
  onSendEmote,
  onOpenTutorial,
}: Props) {
  const { phase, playing, setup, winnerIndex } = snapshot;
  const pc = playing?.pendingCapture;
  const captureMoveValue = pc
    ? Math.min(Math.max(captureArmies, pc.minMove), pc.maxMove)
    : captureArmies;
  const activeIdx =
    phase === "setupClaim" || phase === "setupDeploy"
      ? setup?.activePlayerIndex
      : playing?.activePlayerIndex;
  const myRow =
    typeof myPlayerIndex === "number" ? snapshot.players[myPlayerIndex] : undefined;
  const isMyTurn =
    myRow?.status === "active" &&
    myPlayerIndex !== null &&
    typeof activeIdx === "number" &&
    activeIdx === myPlayerIndex;
  const highlight = isMyTurn
    ? "text-[color:var(--wax-emerald)]"
    : "text-[color:var(--ink-faint)]";
  const deployLeftSetup =
    (phase === "setupClaim" || phase === "setupDeploy") && setup && typeof activeIdx === "number"
      ? setup.deployRemaining[activeIdx]
      : undefined;

  return (
    <div
      className={
        embedded
          ? "flex flex-col gap-3"
          : "parchment-surface flex flex-col gap-4 rounded-2xl p-4 max-md:p-5"
      }
    >
      {embedded && (
        <div className="flex items-center justify-between gap-2">
          <SpinBonusCaptureHud snapshot={snapshot} myPlayerIndex={myPlayerIndex ?? null} />
          <div className="flex shrink-0 items-center gap-1.5">
            {onOpenTutorial && (
              <button
                type="button"
                onClick={onOpenTutorial}
                aria-label="Open field manual"
                title="Field manual"
                className="parchment-surface inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[color:var(--wax-gold)] shadow-sm transition hover:bg-[color:var(--parchment-deep)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)]"
              >
                <HelpCircle className="h-4 w-4" aria-hidden />
              </button>
            )}
            {onSendEmote && <EmoteButton onSelect={onSendEmote} variant="compact" />}
          </div>
        </div>
      )}

      {!embedded && (
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--wax-gold)]/15 text-[color:var(--wax-gold)]">
            <Gauge className="h-5 w-5" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <p className={`font-mono text-[10px] uppercase tracking-[0.22em] md:text-[10px] ${highlight}`}>
              Current phase
            </p>
            <p className="display-serif mt-1 text-lg font-semibold tracking-tight text-[color:var(--ink-strong)]">
              {phaseLabel[phase] ?? phase}
              {playing && (
                <span className="ml-2 font-mono text-sm font-medium capitalize text-[color:var(--wax-red)] md:text-sm">
                  · {playing.subPhase}
                </span>
              )}
            </p>
            {(phase === "setupClaim" || phase === "setupDeploy") && (
              <p className="mt-2 text-base leading-relaxed text-[color:var(--ink-faint)] md:text-sm">
                Claim regions and place starting forces. The map stays in sync for everyone until live play begins.
              </p>
            )}
            {winnerIndex !== null && winnerIndex !== undefined && phase === "ended" && (
              <p className="mt-2 text-base text-[color:var(--wax-emerald)] md:text-sm">
                Victory: Player {winnerIndex + 1}
              </p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {onOpenTutorial && (
              <button
                type="button"
                onClick={onOpenTutorial}
                aria-label="Open field manual"
                title="Field manual"
                className="parchment-surface inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[color:var(--wax-gold)] shadow-sm transition hover:bg-[color:var(--parchment-deep)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)]"
              >
                <HelpCircle className="h-4 w-4" aria-hidden />
              </button>
            )}
            {onSendEmote && <EmoteButton onSelect={onSendEmote} variant="compact" />}
          </div>
        </div>
      )}

      <LastActionRibbon snapshot={snapshot} myPlayerIndex={myPlayerIndex} compact={embedded} />

      {phase === "setupDeploy" && isMyTurn && setup?.reinforceDetail && typeof deployLeftSetup === "number" &&
        (embedded ? (
          <div className="parchment-inset-card rounded-xl px-3 py-3 text-center">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[color:var(--wax-gold)]">
              Troops to place
            </p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-[color:var(--ink-strong)]">
              {deployLeftSetup}
            </p>
          </div>
        ) : (
          <div className="parchment-inset-card rounded-xl px-3 py-2 text-base text-[color:var(--ink-strong)] md:text-sm">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-[color:var(--wax-gold)] md:text-[10px]">
              Reserve grant (this phase)
            </p>
            <p className="mt-1">
              Territories{" "}
              <span className="font-mono text-[color:var(--ink-strong)]">
                max(2, ⌊owned÷3⌋) = {setup.reinforceDetail.fromTerritories}
              </span>
            </p>
            {setup.reinforceDetail.continents.length > 0 ? (
              <ul className="mt-1 list-inside list-disc text-[color:var(--ink-faint)]">
                {setup.reinforceDetail.continents.map((c) => (
                  <li key={c.id}>
                    <span className="text-[color:var(--ink-strong)]">
                      {CONTINENT_DISPLAY_NAME[c.id as ContinentId] ?? c.id}
                    </span>
                    <span className="font-mono text-[color:var(--wax-gold)]"> +{c.bonus}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-[color:var(--ink-mist)]">No full continents controlled yet.</p>
            )}
            <p className="mt-2 border-t border-[color:var(--paper-stroke)] pt-2 font-mono text-sm text-[color:var(--ink-faint)] md:text-xs">
              Full grant{" "}
              <span className="text-[color:var(--ink-strong)]">
                {setup.reinforceDetail.fromTerritories + setup.reinforceDetail.fromContinents}
              </span>
              {" · "}
              left to place{" "}
              <span className="text-[color:var(--wax-gold)]">{deployLeftSetup}</span>
            </p>
          </div>
        ))}

      {phase === "playing" &&
        playing &&
        (playing.subPhase === "spin" || playing.subPhase === "reinforce") && (
          <ReinforcementSpinWheel
            subPhase={playing.subPhase}
            lastSpinBonus={playing.lastSpinBonus}
            revision={snapshot.revision}
            isMyTurn={isMyTurn}
            onResolveSpin={() => send({ type: "resolveBonusSpin" })}
          />
        )}

      {phase === "playing" &&
        playing &&
        (playing.subPhase === "reinforce" || playing.subPhase === "spin") &&
        isMyTurn && (
          <div className="flex flex-col gap-3">
            {playing.reinforceDetail &&
              (embedded ? (
                <div className="parchment-inset-card rounded-xl px-3 py-3 text-center">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[color:var(--wax-gold)]">
                    Troops available to deploy
                  </p>
                  <p className="mt-1 text-3xl font-bold tabular-nums text-[color:var(--ink-strong)]">
                    {playing.reinforcementsRemaining}
                  </p>
                </div>
              ) : (
                <div className="parchment-inset-card rounded-xl px-3 py-2 text-base text-[color:var(--ink-strong)] md:text-sm">
                  <p className="font-mono text-xs uppercase tracking-[0.2em] text-[color:var(--wax-gold)] md:text-[10px]">
                    Reinforcement grant
                  </p>
                  <p className="mt-1">
                    Territories{" "}
                    <span className="font-mono text-[color:var(--ink-strong)]">
                      max(2, ⌊owned÷3⌋) = {playing.reinforceDetail.fromTerritories}
                    </span>
                  </p>
                  {playing.reinforceDetail.continents.length > 0 ? (
                    <ul className="mt-1 list-inside list-disc text-[color:var(--ink-faint)]">
                      {playing.reinforceDetail.continents.map((c) => (
                        <li key={c.id}>
                          <span className="text-[color:var(--ink-strong)]">
                            {CONTINENT_DISPLAY_NAME[c.id as ContinentId] ?? c.id}
                          </span>
                          <span className="font-mono text-[color:var(--wax-gold)]"> +{c.bonus}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-[color:var(--ink-mist)]">No full continents controlled.</p>
                  )}
                  <p className="mt-2 border-t border-[color:var(--paper-stroke)] pt-2 font-mono text-sm text-[color:var(--ink-faint)] md:text-xs">
                    Full grant{" "}
                    <span className="text-[color:var(--ink-strong)]">
                      {playing.reinforceDetail.fromTerritories + playing.reinforceDetail.fromContinents}
                    </span>
                    {" · "}
                    remaining{" "}
                    <span className="text-[color:var(--wax-gold)]">{playing.reinforcementsRemaining}</span>
                  </p>
                </div>
              ))}
            {playing.subPhase === "reinforce" &&
              (embedded ? (
                <p className="text-sm text-[color:var(--ink-faint)]">
                  Tap a green region, then choose{" "}
                  <span className="font-mono font-semibold text-[color:var(--wax-emerald)]">1</span>,{" "}
                  <span className="font-mono font-semibold text-[color:var(--wax-emerald)]">1/2</span>, or all troops
                  in the popup.
                </p>
              ) : (
                <p className="text-base text-[color:var(--ink-faint)] md:text-sm">
                  Tap one of your regions. Each tap places{" "}
                  <span className="font-mono font-semibold text-[color:var(--wax-emerald)]">1</span> army there until
                  your grant is spent.
                </p>
              ))}
            {playing.subPhase === "spin" &&
              (embedded ? (
                <p className="text-sm text-[color:var(--ink-mist)]">Spin the wheel to continue.</p>
              ) : (
                <p className="text-base text-[color:var(--ink-mist)] md:text-sm">
                  Resolve the wheel to unlock reinforcement placement.
                </p>
              ))}
          </div>
        )}

      {phase === "playing" && playing?.pendingCapture && isMyTurn && pc && !suppressCaptureControls && (
        <div className="parchment-inset-card flex flex-col gap-3 rounded-xl border-[color:var(--wax-red)]/50 bg-[color:var(--wax-red)]/8 px-3 py-3">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[color:var(--wax-red)] md:text-[10px]">
            Troop commitment
          </p>
          <p className="text-base text-[color:var(--ink-strong)] md:text-sm">
            Armies to move onto the target region: {pc.minMove}–{pc.maxMove}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <label className="font-mono text-sm text-[color:var(--ink-faint)] md:text-xs" htmlFor="capmove">
              Armies to move
            </label>
            <input
              id="capmove"
              type="range"
              min={pc.minMove}
              max={pc.maxMove}
              value={captureMoveValue}
              onChange={(e) => onCaptureArmiesChange(Number(e.target.value))}
              className="min-h-12 flex-1 accent-[color:var(--wax-red)] md:min-h-11"
            />
            <span className="font-mono text-base text-[color:var(--wax-red)] md:text-sm">{captureMoveValue}</span>
          </div>
          <button
            type="button"
            onClick={() =>
              send({
                type: "confirmCaptureMove",
                fromTerritoryId: pc.fromTerritoryId,
                toTerritoryId: pc.toTerritoryId,
                count: captureMoveValue,
              })
            }
            className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-[color:var(--wax-red)] bg-[color:var(--wax-red)] px-5 text-base font-semibold text-[color:var(--parchment-bg)] shadow-[0_4px_14px_-6px_rgba(155,28,28,0.45)] transition hover:bg-[color:var(--wax-red-bright)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] md:min-h-11 md:text-sm"
          >
            Confirm move
          </button>
        </div>
      )}

      {phase === "playing" && playing?.subPhase === "fortify" && isMyTurn && fortifyMax > 0 && !suppressFortifyControls && (
        <div className="flex flex-wrap items-center gap-3">
          <label className="font-mono text-sm text-[color:var(--ink-faint)] md:text-xs" htmlFor="fort">
            Fortify armies
          </label>
          <input
            id="fort"
            type="range"
            min={1}
            max={fortifyMax}
            value={Math.min(fortifyAmount, fortifyMax)}
            onChange={(e) => onFortifyAmountChange(Number(e.target.value))}
            className="min-h-12 flex-1 accent-[#5c2b66] md:min-h-11"
          />
          <span className="font-mono text-base text-[#5c2b66] md:text-sm">
            {Math.min(fortifyAmount, fortifyMax)}
          </span>
        </div>
      )}
      {phase === "playing" && playing?.subPhase === "fortify" && isMyTurn && fortifyMax === 0 && (
        <p className="text-base text-[color:var(--ink-mist)] md:text-sm">
          {fortifyFromId
            ? "That territory only has 1 army. Choose another source or end turn."
            : "Tap a source with 2+ armies, then a connected friendly territory."}
        </p>
      )}

      <div className="parchment-inset-card flex flex-col gap-3 rounded-xl p-3 md:flex-row md:flex-wrap md:items-center md:gap-3 md:p-4">
        {phase === "playing" &&
          playing?.subPhase === "attack" &&
          isMyTurn &&
          !playing?.pendingCapture &&
          !suppressPhaseAdvanceControls && (
          <>
            <button
              type="button"
              onClick={() => send({ type: "endAttacks" })}
              className="inline-flex min-h-12 min-w-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-[color:var(--wax-gold)]/50 bg-[color:var(--wax-gold)]/15 px-5 text-sm font-semibold text-[color:var(--wax-gold)] transition hover:bg-[color:var(--wax-gold)]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] md:min-h-11 md:flex-initial md:text-sm"
            >
              <Crosshair className="h-5 w-5 md:h-4 md:w-4" aria-hidden />
              End attacks
            </button>
            <label className="inline-flex min-h-12 flex-1 cursor-pointer items-center gap-3 rounded-xl border border-[#5c2b66]/45 bg-[#5c2b66]/10 px-4 py-2 text-sm text-[#3b1942] md:min-h-11 md:flex-initial md:gap-2 md:px-3 md:text-sm">
              <input
                type="checkbox"
                checked={attackUseTurbo}
                onChange={(e) => onAttackUseTurboChange(e.target.checked)}
                className="h-5 w-5 shrink-0 rounded border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)] text-[#5c2b66] focus:ring-[#5c2b66]/40 md:h-5 md:w-5"
              />
              Turbo attack
            </label>
          </>
        )}
        {phase === "playing" &&
          playing?.subPhase === "fortify" &&
          isMyTurn &&
          !suppressPhaseAdvanceControls && (
          <>
            <button
              type="button"
              onClick={() => send({ type: "endFortify" })}
              className="inline-flex min-h-12 min-w-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-[color:var(--wax-emerald)]/50 bg-[color:var(--wax-emerald)]/15 px-5 text-sm font-semibold text-[color:var(--wax-emerald)] transition hover:bg-[color:var(--wax-emerald)]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-emerald)] md:min-h-11 md:flex-initial md:text-sm"
            >
              <Flag className="h-5 w-5 md:h-4 md:w-4" aria-hidden />
              End turn
            </button>
          </>
        )}
        {phase === "playing" && playing?.subPhase === "attack" && isMyTurn && !playing?.pendingCapture && (
          <div className="flex w-full items-start gap-2 text-sm text-[color:var(--ink-mist)] md:w-auto md:flex-1 md:text-xs">
            <Swords className="mt-0.5 h-5 w-5 shrink-0 text-[color:var(--wax-red)] md:h-4 md:w-4" aria-hidden />
            <span>
              Tap attacker, then adjacent target. Empty regions need a troop count in this panel. Turbo repeats rolls
              until you stop or must confirm.
            </span>
          </div>
        )}
        {phase === "playing" && playing?.subPhase === "fortify" && isMyTurn && (
          <div className="flex items-start gap-2 text-sm text-[color:var(--ink-mist)] md:text-xs">
            <SkipForward className="mt-0.5 h-5 w-5 shrink-0 md:h-4 md:w-4" aria-hidden />
            <span>
              Tap source, then a friendly connected destination, set the army count, then Execute fortify — or End
              turn to skip
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

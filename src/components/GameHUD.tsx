"use client";

import { Crosshair, Flag, Gauge, SkipForward, Swords } from "lucide-react";
import { CONTINENT_DISPLAY_NAME, type ContinentId } from "@/data/risk-board";
import { ReinforcementSpinWheel } from "@/components/reinforcement-spin-wheel";
import { SpinBonusCaptureHud } from "@/components/RiskBoardMap";
import type { ClientToServerMessage, RoomSnapshot } from "@/types/game-room";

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
  const highlight = isMyTurn ? "text-emerald-400" : "text-slate-400";
  const deployLeftSetup =
    (phase === "setupClaim" || phase === "setupDeploy") && setup && typeof activeIdx === "number"
      ? setup.deployRemaining[activeIdx]
      : undefined;

  return (
    <div
      className={
        embedded
          ? "flex flex-col gap-3"
          : "flex flex-col gap-4 rounded-2xl border border-white/10 bg-slate-950/85 p-4 shadow-inner shadow-black/30 backdrop-blur-md max-md:p-5"
      }
    >
      {embedded && (
        <SpinBonusCaptureHud snapshot={snapshot} myPlayerIndex={myPlayerIndex ?? null} />
      )}

      {!embedded && (
        <div className="flex gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-500/20 bg-cyan-500/10 text-cyan-300/90">
            <Gauge className="h-5 w-5" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <p className={`font-mono text-[10px] uppercase tracking-[0.22em] md:text-[10px] ${highlight}`}>
              Current phase
            </p>
            <p className="mt-1 text-lg font-semibold tracking-tight text-slate-100">
              {phaseLabel[phase] ?? phase}
              {playing && (
                <span className="ml-2 font-mono text-sm font-medium capitalize text-cyan-300/90 md:text-sm">
                  · {playing.subPhase}
                </span>
              )}
            </p>
            {(phase === "setupClaim" || phase === "setupDeploy") && (
              <p className="mt-2 text-base leading-relaxed text-slate-400 md:text-sm">
                Claim regions and place starting forces. The map stays in sync for everyone until live play begins.
              </p>
            )}
            {winnerIndex !== null && winnerIndex !== undefined && phase === "ended" && (
              <p className="mt-2 text-base text-emerald-400 md:text-sm">Victory: Player {winnerIndex + 1}</p>
            )}
          </div>
        </div>
      )}

      {phase === "setupDeploy" && isMyTurn && setup?.reinforceDetail && typeof deployLeftSetup === "number" &&
        (embedded ? (
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3 py-3 text-center">
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-200/80">Troops to place</p>
            <p className="mt-1 text-3xl font-bold tabular-nums text-amber-100">{deployLeftSetup}</p>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 text-base text-slate-300 md:text-sm">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-amber-200/80 md:text-[10px]">
              Reserve grant (this phase)
            </p>
            <p className="mt-1">
              Territories{" "}
              <span className="font-mono text-slate-100">
                max(2, ⌊owned÷3⌋) = {setup.reinforceDetail.fromTerritories}
              </span>
            </p>
            {setup.reinforceDetail.continents.length > 0 ? (
              <ul className="mt-1 list-inside list-disc text-slate-400">
                {setup.reinforceDetail.continents.map((c) => (
                  <li key={c.id}>
                    <span className="text-slate-200">{CONTINENT_DISPLAY_NAME[c.id as ContinentId] ?? c.id}</span>
                    <span className="font-mono text-amber-200/90"> +{c.bonus}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-slate-500">No full continents controlled yet.</p>
            )}
            <p className="mt-2 border-t border-white/10 pt-2 font-mono text-sm text-slate-400 md:text-xs">
              Full grant{" "}
              <span className="text-slate-100">
                {setup.reinforceDetail.fromTerritories + setup.reinforceDetail.fromContinents}
              </span>
              {" · "}
              left to place{" "}
              <span className="text-amber-200">{deployLeftSetup}</span>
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
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3 py-3 text-center">
                  <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-amber-200/80">
                    Troops available to deploy
                  </p>
                  <p className="mt-1 text-3xl font-bold tabular-nums text-amber-100">
                    {playing.reinforcementsRemaining}
                  </p>
                </div>
              ) : (
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2 text-base text-slate-300 md:text-sm">
                  <p className="font-mono text-xs uppercase tracking-[0.2em] text-amber-200/80 md:text-[10px]">
                    Reinforcement grant
                  </p>
                  <p className="mt-1">
                    Territories{" "}
                    <span className="font-mono text-slate-100">
                      max(2, ⌊owned÷3⌋) = {playing.reinforceDetail.fromTerritories}
                    </span>
                  </p>
                  {playing.reinforceDetail.continents.length > 0 ? (
                    <ul className="mt-1 list-inside list-disc text-slate-400">
                      {playing.reinforceDetail.continents.map((c) => (
                        <li key={c.id}>
                          <span className="text-slate-200">{CONTINENT_DISPLAY_NAME[c.id as ContinentId] ?? c.id}</span>
                          <span className="font-mono text-amber-200/90"> +{c.bonus}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-slate-500">No full continents controlled.</p>
                  )}
                  <p className="mt-2 border-t border-white/10 pt-2 font-mono text-sm text-slate-400 md:text-xs">
                    Full grant{" "}
                    <span className="text-slate-100">
                      {playing.reinforceDetail.fromTerritories + playing.reinforceDetail.fromContinents}
                    </span>
                    {" · "}
                    remaining{" "}
                    <span className="text-amber-200">{playing.reinforcementsRemaining}</span>
                  </p>
                </div>
              ))}
            {playing.subPhase === "reinforce" &&
              (embedded ? (
                <p className="text-sm text-slate-400">
                  Tap a green region, then choose <span className="font-mono font-semibold text-emerald-400">1</span>,{" "}
                  <span className="font-mono font-semibold text-emerald-400">1/2</span>, or all troops in the popup.
                </p>
              ) : (
                <p className="text-base text-slate-400 md:text-sm">
                  Tap one of your regions. Each tap places <span className="font-mono font-semibold text-emerald-400">1</span>{" "}
                  army there until your grant is spent.
                </p>
              ))}
            {playing.subPhase === "spin" &&
              (embedded ? (
                <p className="text-sm text-slate-500">Spin the wheel to continue.</p>
              ) : (
                <p className="text-base text-slate-500 md:text-sm">
                  Resolve the wheel to unlock reinforcement placement.
                </p>
              ))}
          </div>
        )}

      {phase === "playing" && playing?.pendingCapture && isMyTurn && pc && !suppressCaptureControls && (
        <div className="flex flex-col gap-3 rounded-xl border border-rose-500/35 bg-rose-950/40 px-3 py-3">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-rose-200/90 md:text-[10px]">
            Troop commitment
          </p>
          <p className="text-base text-slate-300 md:text-sm">
            Armies to move onto the target region: {pc.minMove}–{pc.maxMove}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <label className="font-mono text-sm text-slate-500 md:text-xs" htmlFor="capmove">
              Armies to move
            </label>
            <input
              id="capmove"
              type="range"
              min={pc.minMove}
              max={pc.maxMove}
              value={captureMoveValue}
              onChange={(e) => onCaptureArmiesChange(Number(e.target.value))}
              className="min-h-12 flex-1 accent-rose-500 md:min-h-11"
            />
            <span className="font-mono text-base text-rose-200 md:text-sm">{captureMoveValue}</span>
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
            className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-rose-400/45 bg-rose-500/25 px-5 text-base font-semibold text-rose-50 shadow-md shadow-rose-950/30 transition hover:bg-rose-500/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-400/50 md:min-h-11 md:text-sm"
          >
            Confirm move
          </button>
        </div>
      )}

      {phase === "playing" && playing?.subPhase === "fortify" && isMyTurn && fortifyMax > 0 && !suppressFortifyControls && (
        <div className="flex flex-wrap items-center gap-3">
          <label className="font-mono text-sm text-slate-500 md:text-xs" htmlFor="fort">
            Fortify armies
          </label>
          <input
            id="fort"
            type="range"
            min={1}
            max={fortifyMax}
            value={Math.min(fortifyAmount, fortifyMax)}
            onChange={(e) => onFortifyAmountChange(Number(e.target.value))}
            className="min-h-12 flex-1 accent-violet-500 md:min-h-11"
          />
          <span className="font-mono text-base text-rose-300 md:text-sm">{Math.min(fortifyAmount, fortifyMax)}</span>
        </div>
      )}
      {phase === "playing" && playing?.subPhase === "fortify" && isMyTurn && fortifyMax === 0 && (
        <p className="text-base text-slate-500 md:text-sm">
          {fortifyFromId
            ? "That territory only has 1 army. Choose another source or end turn."
            : "Tap a source with 2+ armies, then a connected friendly territory."}
        </p>
      )}

      <div className="flex flex-col gap-3 rounded-xl border border-white/5 bg-black/20 p-3 md:flex-row md:flex-wrap md:items-center md:gap-3 md:p-4">
        {phase === "playing" &&
          playing?.subPhase === "attack" &&
          isMyTurn &&
          !playing?.pendingCapture &&
          !suppressPhaseAdvanceControls && (
          <>
            <button
              type="button"
              onClick={() => send({ type: "endAttacks" })}
              className="inline-flex min-h-12 min-w-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-5 text-sm font-semibold text-amber-50 transition hover:bg-amber-500/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400/50 md:min-h-11 md:flex-initial md:text-sm"
            >
              <Crosshair className="h-5 w-5 md:h-4 md:w-4" aria-hidden />
              End attacks
            </button>
            <label className="inline-flex min-h-12 flex-1 cursor-pointer items-center gap-3 rounded-xl border border-violet-500/35 bg-violet-500/10 px-4 py-2 text-sm text-violet-100 md:min-h-11 md:flex-initial md:gap-2 md:px-3 md:text-sm">
              <input
                type="checkbox"
                checked={attackUseTurbo}
                onChange={(e) => onAttackUseTurboChange(e.target.checked)}
                className="h-5 w-5 shrink-0 rounded border-slate-600 bg-slate-900 text-violet-500 focus:ring-violet-500/40 md:h-5 md:w-5"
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
              className="inline-flex min-h-12 min-w-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-emerald-500/45 bg-emerald-500/15 px-5 text-sm font-semibold text-emerald-50 transition hover:bg-emerald-500/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400/50 md:min-h-11 md:flex-initial md:text-sm"
            >
              <Flag className="h-5 w-5 md:h-4 md:w-4" aria-hidden />
              End turn
            </button>
          </>
        )}
        {phase === "playing" && playing?.subPhase === "attack" && isMyTurn && !playing?.pendingCapture && (
          <div className="flex w-full items-start gap-2 text-sm text-slate-500 md:w-auto md:flex-1 md:text-xs">
            <Swords className="mt-0.5 h-5 w-5 shrink-0 text-rose-400/90 md:h-4 md:w-4" aria-hidden />
            <span>
              Tap attacker, then adjacent target. Empty regions need a troop count in this panel. Turbo repeats rolls
              until you stop or must confirm.
            </span>
          </div>
        )}
        {phase === "playing" && playing?.subPhase === "fortify" && isMyTurn && (
          <div className="flex items-start gap-2 text-sm text-slate-500 md:text-xs">
            <SkipForward className="mt-0.5 h-5 w-5 shrink-0 md:h-4 md:w-4" aria-hidden />
            <span>
              Tap source, then friendly destination, then confirm in map (coming) or use End turn to skip
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

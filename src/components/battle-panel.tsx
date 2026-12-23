"use client";

/**
 * The one card that says what is happening and holds every control for it.
 * The same card sits beside the players on a wide screen and becomes the bottom
 * sheet on a phone, so there is a single place to look and to press.
 */
import { motion, useReducedMotion } from "framer-motion";
import { Minus, Plus } from "lucide-react";
import { BattleDice } from "@/components/battle-dice";
import { PhaseTabs, playerName } from "@/components/player-strip";
import { CONTINENT_DISPLAY_NAME, TERRITORY_BY_ID, type ContinentId } from "@/data/risk-board";
import type { BoardMove } from "@/lib/board-moves";
import { formatCaptureOdds } from "@/lib/capture-odds";
import { colorForPlayer } from "@/lib/player-colors";
import type { ReinforceDetail, RoomSnapshot } from "@/types/game-room";

export type PlaceStep = "one" | "half" | "all";

export function placeCount(step: PlaceStep, left: number): number {
  if (step === "all") return left;
  if (step === "half") return Math.max(1, Math.ceil(left / 2));
  return Math.min(1, left);
}

type Battle = Extract<BoardMove, { kind: "battle" }>;

type Props = {
  snapshot: RoomSnapshot;
  myPlayerIndex: number | null;
  isMyTurn: boolean;
  compact: boolean;
  /** Latest battle and the batch it came from; null once the board has moved on. */
  battle: { seq: number; move: Battle } | null;
  /** Dice still tumbling: results stay secret. */
  settling: boolean;
  sourceId: string | null;
  targetId: string | null;
  /** Whether any region can still attack or fortify. */
  hasLegalPick: boolean;
  mustTradeCards: boolean;
  onOpenCards: () => void;
  placeStep: PlaceStep;
  onPlaceStep: (s: PlaceStep) => void;
  keepRolling: boolean;
  onKeepRolling: (v: boolean) => void;
  onAttack: () => void;
  onEndAttacks: () => void;
  /** Armies for the pending capture or fortify move. */
  amount: number;
  onAmount: (n: number) => void;
  onConfirmCapture: () => void;
  onFortify: () => void;
  fortifyMax: number;
  onEndTurn: () => void;
  onOpenResults?: () => void;
};

const regionName = (id: string) => TERRITORY_BY_ID[id]?.name ?? id;
const armies = (n: number) => `${n} ${n === 1 ? "army" : "armies"}`;

function grantText(d: ReinforceDetail | undefined): string {
  if (!d) return "";
  const parts = [
    `${d.fromTerritories} for your regions`,
    ...d.continents.map((c) => `${c.bonus} for ${CONTINENT_DISPLAY_NAME[c.id as ContinentId] ?? c.id}`),
  ];
  return `You get ${parts.join(", ")}.`;
}

function lossText(b: Battle, name: (i: number) => string): string {
  const parts: string[] = [];
  if (b.attackerLoss > 0) parts.push(`${name(b.attacker)} lost ${b.attackerLoss}`);
  if (b.defenderLoss > 0) parts.push(`${name(b.defender)} lost ${b.defenderLoss}`);
  return parts.length > 0 ? `${parts.join(", ")}.` : "";
}

export function BattlePanel(p: Props) {
  const { snapshot, isMyTurn, battle, settling, sourceId, targetId, compact } = p;
  const { phase, playing, setup, players, territoryState: ts, winnerIndex } = snapshot;
  const active = setup?.activePlayerIndex ?? playing?.activePlayerIndex ?? 0;
  const me = p.myPlayerIndex;
  const name = (i: number) => (i === me ? "You" : playerName(players, i));
  const sub = playing?.subPhase;
  const capture = playing?.pendingCapture;

  let title = "";
  let detail = "";
  let stat: { value: string; label: string } | null = null;
  let controls: React.ReactNode = null;
  /** Remounts the text so a new instruction slides in. */
  let key: string = `${phase}-${sub ?? ""}-${active}`;

  const endButton = (label: string, onClick: () => void, primary: boolean) => (
    <button type="button" onClick={onClick} className={`btn ${primary ? "btn-primary flex-1" : "btn-quiet shrink-0"}`}>
      {label}
    </button>
  );

  if (phase === "ended") {
    title = winnerIndex === null ? "The match is over" : `${name(winnerIndex)} ${winnerIndex === me ? "win" : "wins"}`;
    detail = settling ? "" : "The board stays as it was at the end.";
    if (p.onOpenResults) controls = endButton("See the results", p.onOpenResults, true);
  } else if (battle && settling) {
    title = `${name(battle.move.attacker)} ${battle.move.attacker === me ? "attack" : "attacks"} ${regionName(battle.move.to)}`;
    detail = `From ${regionName(battle.move.from)}`;
    key = `roll-${battle.seq}`;
  } else if (!isMyTurn) {
    if (battle) {
      title = battle.move.captured
        ? `${name(battle.move.attacker)} took ${regionName(battle.move.to)}`
        : `${regionName(battle.move.to)} held`;
      detail = lossText(battle.move, name);
      key = `result-${battle.seq}`;
    } else {
      title = me === null || players[me]?.status !== "active" ? `${playerName(players, active)} is playing` : `${playerName(players, active)}'s turn`;
      detail =
        phase === "setupClaim"
          ? "Claiming regions."
          : phase === "setupDeploy" || sub === "reinforce"
            ? "Placing armies."
            : sub === "spin"
              ? "Spinning for extra armies."
              : sub === "fortify"
                ? "Moving armies."
                : "Choosing an attack.";
    }
  } else if (phase === "setupClaim" || phase === "setupDeploy") {
    const left = setup?.deployRemaining[active] ?? 0;
    const free = Object.values(ts).some((c) => c.ownerIndex < 0);
    title = phase === "setupClaim" && free ? "Claim a region" : "Place an army";
    detail =
      phase === "setupClaim" && free
        ? "Pick any bare region, or add to one you already hold."
        : "Pick one of your regions to add an army.";
    stat = { value: String(left), label: left === 1 ? "army left" : "armies left" };
  } else if (sub === "spin") {
    title = "You earned a spin";
    detail = "Spin the wheel before you place armies.";
  } else if (p.mustTradeCards) {
    title = "Trade in cards first";
    detail = "You hold five cards, so you have to trade a set before placing armies.";
    controls = endButton("Open your cards", p.onOpenCards, true);
  } else if (sub === "reinforce") {
    const left = playing!.reinforcementsRemaining;
    title = `Place ${armies(left)}`;
    detail = `${grantText(playing!.reinforceDetail)} Pick a region to add ${
      p.placeStep === "one" || left === 1 ? "one" : p.placeStep === "half" ? "half" : "them all"
    }.`;
    stat = { value: String(left), label: "to place" };
    controls = (
      <fieldset className="w-full">
        <legend className="sr-only">Armies to add with each pick</legend>
        <div className="grid grid-cols-3 gap-2">
          {(["one", "half", "all"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={p.placeStep === s}
              onClick={() => p.onPlaceStep(s)}
              className={`btn btn-sm ${p.placeStep === s ? "btn-primary" : "btn-quiet"}`}
            >
              {s === "one" ? "One" : s === "half" ? `Half (${placeCount("half", left)})` : `All (${left})`}
            </button>
          ))}
        </div>
      </fieldset>
    );
  } else if (capture) {
    title = `${regionName(capture.toTerritoryId)} is yours`;
    detail = `Choose how many armies move in from ${regionName(capture.fromTerritoryId)}.`;
    key = `capture-${capture.toTerritoryId}`;
    const total = (ts[capture.fromTerritoryId]?.armies ?? 0) + (ts[capture.toTerritoryId]?.armies ?? 0);
    controls = (
      <AmountPicker
        value={p.amount}
        min={capture.minMove}
        max={capture.maxMove}
        onChange={p.onAmount}
        note={`${armies(total - p.amount)} left in ${regionName(capture.fromTerritoryId)}`}
        compact={compact}
        confirm={`Move ${p.amount} in`}
        onConfirm={p.onConfirmCapture}
      />
    );
  } else if (sub === "attack") {
    const done = endButton("Done attacking", p.onEndAttacks, false);
    const again =
      battle !== null && battle.move.attacker === me && battle.move.from === sourceId && battle.move.to === targetId;
    const rollToggle = (
      <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-bold leading-tight text-ink">
        <input
          type="checkbox"
          checked={p.keepRolling}
          onChange={(e) => p.onKeepRolling(e.target.checked)}
          className="h-6 w-6 shrink-0 accent-[color:var(--accent)]"
        />
        {compact ? "Keep rolling until it is settled" : "Keep rolling"}
      </label>
    );
    if (sourceId && targetId) {
      const a = ts[sourceId]?.armies ?? 0;
      const d = ts[targetId]?.armies ?? 0;
      const free = (ts[targetId]?.ownerIndex ?? -1) < 0;
      title = again ? `${regionName(targetId)} holds` : `${free ? "Take" : "Attack"} ${regionName(targetId)}`;
      detail = again
        ? `${lossText(battle.move, name)} Now ${a} against ${d}, ${formatCaptureOdds(a, d)} to win it.`
        : free
          ? `Nobody holds it. You move in from ${regionName(sourceId)}.`
          : `From ${regionName(sourceId)}, ${a} against ${d}.`;
      if (!again) stat = { value: formatCaptureOdds(a, d), label: free ? "to take" : "to win it" };
      key = `target-${sourceId}-${targetId}-${again ? battle.seq : ""}`;
      controls = (
        <>
          {!free && rollToggle}
          <div className="flex flex-1 gap-3">
            <button type="button" onClick={p.onAttack} className="btn btn-primary flex-1">
              {free ? "Move in" : again ? "Attack again" : p.keepRolling ? "Attack" : "Roll the dice"}
            </button>
            {done}
          </div>
        </>
      );
    } else if (sourceId) {
      title = `Attack from ${regionName(sourceId)}`;
      detail = "Pick a dashed neighbour. The tags show your chance of taking it.";
      key = `source-${sourceId}`;
      controls = (
        <>
          {rollToggle}
          <div className="flex">{done}</div>
        </>
      );
    } else {
      const mine = battle !== null && battle.move.attacker === me;
      title = mine
        ? battle.move.captured
          ? `You took ${regionName(battle.move.to)}`
          : `${regionName(battle.move.to)} holds`
        : p.hasLegalPick
          ? "Pick a region to attack from"
          : "No attacks left";
      detail = mine
        ? `${lossText(battle.move, name)} ${p.hasLegalPick ? "Pick a region to attack from." : "You have no attacks left."}`
        : p.hasLegalPick
          ? "Outlined regions have armies to spare."
          : "Attacking takes at least two armies next to a rival.";
      key = `pick-${mine ? battle.seq : ""}`;
      controls = endButton("Done attacking", p.onEndAttacks, !p.hasLegalPick);
    }
  } else if (sub === "fortify") {
    if (sourceId && targetId && p.fortifyMax > 0) {
      title = `${regionName(sourceId)} to ${regionName(targetId)}`;
      detail = "Choose how many armies to move.";
      key = `fortify-${sourceId}-${targetId}`;
      controls = (
        <AmountPicker
          value={p.amount}
          min={1}
          max={p.fortifyMax}
          onChange={p.onAmount}
          note={`${armies((ts[sourceId]?.armies ?? 0) - p.amount)} left in ${regionName(sourceId)}`}
          compact={compact}
          confirm={`Move ${p.amount}`}
          onConfirm={p.onFortify}
          extra={endButton("End turn", p.onEndTurn, false)}
        />
      );
    } else {
      title = sourceId ? `Move from ${regionName(sourceId)}` : p.hasLegalPick ? "Move armies, or end your turn" : "End your turn";
      detail = sourceId
        ? "Pick any of your regions connected to it."
        : p.hasLegalPick
          ? "Pick a region to move armies from. This step is optional."
          : "You have no spare armies to move.";
      key = `fortify-${sourceId ?? ""}`;
      controls = endButton("End turn", p.onEndTurn, !sourceId);
    }
  }

  const combat = snapshot.lastCombat;
  const showDice = battle !== null && combat !== null && combat.attackerRolls.length > 0 && !capture;
  // Keep the dice on the table until they have been read, even though the capture prompt is next.
  const showCaptureDice = battle !== null && combat !== null && capture && settling;

  return (
    <section
      aria-label="Your move"
      className={`parchment-surface-strong flex flex-col ${
        compact
          ? "gap-3 rounded-t-3xl px-4 sideways:w-[21rem] sideways:shrink-0 sideways:overflow-y-auto sideways:rounded-l-3xl sideways:rounded-tr-none pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 !shadow-[0_-8px_24px_var(--card-shadow)]"
          : `justify-between gap-4 rounded-2xl p-5 ${phase === "playing" ? "min-h-[11.5rem]" : ""}`
      }`}
    >
      {compact && <PhaseTabs snapshot={snapshot} compact />}
      <div className={compact ? "flex flex-col gap-3" : "flex min-h-[4.25rem] items-center justify-between gap-5"}>
        <Headline id={key} title={title} detail={detail} stat={settling ? null : stat} compact={compact} />
        {(showDice || showCaptureDice) && (
          <div className="flex justify-center">
            <BattleDice
              key={battle.seq}
              combat={combat}
              attacker={colorForPlayer(players, battle.move.attacker)}
              defender={colorForPlayer(players, battle.move.defender)}
              roll
              size={42}
            />
          </div>
        )}
      </div>
      {!settling && controls && (
        <div className={compact ? "flex flex-col gap-3" : "flex items-center justify-between gap-5 [&>:only-child]:ml-auto"}>{controls}</div>
      )}
    </section>
  );
}

function Headline({
  id,
  title,
  detail,
  stat,
  compact,
}: {
  id: string;
  title: string;
  detail: string;
  stat: { value: string; label: string } | null;
  compact: boolean;
}) {
  const reduced = useReducedMotion() === true;
  return (
    <div className="flex min-w-0 flex-1 items-start justify-between gap-4" aria-live="polite">
      <motion.div
        key={id}
        initial={reduced ? false : { x: -14, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="min-w-0"
      >
        <h2 className={`font-display leading-tight text-ink-strong ${compact ? "text-2xl" : "text-[1.6rem]"}`}>{title}</h2>
        {detail && <p className="mt-1 text-[0.95rem] font-semibold leading-snug text-ink-faint">{detail}</p>}
      </motion.div>
      {stat && (
        <div className="shrink-0 text-right">
          <motion.p
            key={stat.value}
            initial={reduced ? false : { scale: 1.35 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 500, damping: 18 }}
            className="font-display origin-right text-3xl leading-none tabular-nums text-accent"
          >
            {stat.value}
          </motion.p>
          <p className="mt-1 text-sm font-bold text-ink-faint">{stat.label}</p>
        </div>
      )}
    </div>
  );
}

function AmountPicker({
  value,
  min,
  max,
  onChange,
  note,
  confirm,
  onConfirm,
  extra,
  compact,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  note: string;
  confirm: string;
  onConfirm: () => void;
  extra?: React.ReactNode;
  compact: boolean;
}) {
  const set = (n: number) => onChange(Math.min(max, Math.max(min, n)));
  return (
    <>
      {max > min && (
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3">
            <button type="button" className="btn btn-quiet btn-icon shrink-0" onClick={() => set(value - 1)} disabled={value <= min} aria-label="One fewer">
              <Minus className="h-5 w-5" aria-hidden />
            </button>
            <input
              type="range"
              className="peg min-w-0"
              min={min}
              max={max}
              value={value}
              onChange={(e) => set(Number(e.target.value))}
              aria-label="Armies to move"
              aria-valuetext={`${value}, ${note}`}
            />
            <button type="button" className="btn btn-quiet btn-icon shrink-0" onClick={() => set(value + 1)} disabled={value >= max} aria-label="One more">
              <Plus className="h-5 w-5" aria-hidden />
            </button>
          </div>
          <p className={`mt-1.5 text-center text-sm font-bold leading-tight text-ink-faint ${compact ? "" : "-mb-1"}`}>{note}</p>
        </div>
      )}
      <div className={`flex gap-3 ${compact || max <= min ? "flex-1" : "shrink-0"}`}>
        <button type="button" onClick={onConfirm} className="btn btn-primary min-w-32 flex-1">
          {confirm}
        </button>
        {extra}
      </div>
    </>
  );
}

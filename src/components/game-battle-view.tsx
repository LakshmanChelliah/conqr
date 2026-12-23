"use client";

/**
 * In-match table: players, board, and the one card with every control.
 *
 * Turns RoomSnapshot into legal picks and sends ClientToServerMessage intents
 * over the shared socket. Only selection lives here; army counts and dice always
 * come from the server, and `useBoardPlayback` turns them into something to watch.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type PartySocket from "partysocket";
import { HelpCircle, Layers } from "lucide-react";
import { motion, useAnimationControls, useReducedMotion } from "framer-motion";
import { BattlePanel, placeCount, type PlaceStep } from "@/components/battle-panel";
import { CardsDialog } from "@/components/cards-dialog";
import { EmoteButton } from "@/components/emote-button";
import { PhaseTabs, PlayerStrip, playerName } from "@/components/player-strip";
import { PlayersDialog } from "@/components/players-dialog";
import { ReinforcementSpinWheel } from "@/components/reinforcement-spin-wheel";
import { RiskBoardMap, type BoardFocus } from "@/components/RiskBoardMap";
import { TableToast, type TableNews } from "@/components/table-toast";
import { TERRITORIES, TERRITORY_BY_ID } from "@/data/risk-board";
import { useBoardFeel } from "@/hooks/use-board-feel";
import { useBoardPlayback, type MoveBatch } from "@/hooks/use-board-playback";
import { useEmoteFeed } from "@/hooks/use-emote-feed";
import type { EmoteEvent } from "@/hooks/use-game-socket";
import { useMobileMapLayout } from "@/hooks/use-mobile-map";
import { regionsToWatch } from "@/lib/board-moves";
import { localBattleOutcome } from "@/lib/combat-outcome";
import { computeAcceptableTerritoryIds } from "@/lib/map-acceptable-inputs";
import { colorForPlayer } from "@/lib/player-colors";
import type { ClientToServerMessage, EmoteId, RoomSnapshot, SeatDossier } from "@/types/game-room";

type Props = {
  snapshot: RoomSnapshot;
  myConnectionId: string | null;
  /** While reconnecting, connection id is empty on the seat: match by stable seat index from stored resume meta. */
  pendingResumePlayerIndex?: number | null;
  socketRef: React.RefObject<PartySocket | null>;
  emoteEvents: readonly EmoteEvent[];
  onSendEmote: (emoteId: EmoteId) => void;
  /** Re-opens the rules walkthrough. */
  onOpenTutorial: () => void;
  /** Private per-seat payload (hand + mission). Server unicasts when it changes. */
  dossier: SeatDossier | null;
  /** Trade a 3-card set; the server enforces validity. */
  onTradeCards: (cardIds: [string, string, string]) => void;
  /** Reopens the results after they were closed. */
  onOpenResults?: () => void;
};

const NO_IDS: ReadonlySet<string> = new Set();
const NEWS_MS = 1900;
const FORCED_TRADE_HAND = 5;

type Pick = { source: string | null; target: string | null };
const NO_PICK: Pick = { source: null, target: null };

/** The headline worth calling out from a batch of moves, if any. */
function newsFrom(batch: MoveBatch, snapshot: RoomSnapshot, me: number | null): TableNews | null {
  const { players } = snapshot;
  const id = String(batch.seq);
  const out = batch.moves.find((m) => m.kind === "out");
  if (out?.kind === "out") {
    const who = out.playerIndex === me ? "You are" : `${playerName(players, out.playerIndex)} is`;
    return { id, text: `${who} out`, color: colorForPlayer(players, out.playerIndex), fallen: true };
  }
  if (me === null) return null;
  if (batch.moves.some((m) => m.kind === "turn" && m.playerIndex === me)) {
    return { id, text: "Your turn", color: colorForPlayer(players, me) };
  }
  if (batch.moves.some((m) => m.kind === "card" && m.playerIndex === me)) {
    return { id, text: "You earned a card", color: colorForPlayer(players, me) };
  }
  return null;
}

function lastBattle(batches: readonly MoveBatch[]) {
  for (let i = batches.length - 1; i >= 0; i--) {
    const move = batches[i]!.moves.find((m) => m.kind === "battle");
    if (move?.kind === "battle") return { seq: batches[i]!.seq, move };
  }
  return null;
}

export function GameBattleView({
  snapshot,
  myConnectionId,
  pendingResumePlayerIndex = null,
  socketRef,
  emoteEvents,
  onSendEmote,
  onOpenTutorial,
  dossier,
  onTradeCards,
  onOpenResults,
}: Props) {
  const mobile = useMobileMapLayout();
  const reduced = useReducedMotion() === true;
  const shake = useAnimationControls();

  const [mutedSeats, setMutedSeats] = useState<ReadonlySet<number>>(() => new Set<number>());
  const emoteFeed = useEmoteFeed(emoteEvents, mutedSeats);
  const [playersOpen, setPlayersOpen] = useState(false);
  const [cardsOpen, setCardsOpen] = useState(false);

  const [pick, setPick] = useState<Pick>(NO_PICK);
  const [amount, setAmount] = useState<{ key: string; value: number }>({ key: "", value: 1 });
  const [placeStep, setPlaceStep] = useState<PlaceStep>("one");
  const [keepRolling, setKeepRolling] = useState(() => snapshot.gameRules?.turboAttackByDefault ?? true);

  const { territoryState: shown, batches, settling } = useBoardPlayback(snapshot, reduced);

  const send = useCallback(
    (msg: ClientToServerMessage) => {
      const s = socketRef.current;
      if (s && s.readyState === WebSocket.OPEN) s.send(JSON.stringify(msg));
    },
    [socketRef]
  );

  const mySeat =
    snapshot.players.find((p) => myConnectionId !== null && p.connectionId === myConnectionId) ??
    snapshot.players.find((p) => p.playerIndex === pendingResumePlayerIndex);
  const me = mySeat?.playerIndex ?? null;
  const { phase, playing, territoryState: ts } = snapshot;
  const activeIndex =
    phase === "ended" ? null : (snapshot.setup?.activePlayerIndex ?? playing?.activePlayerIndex ?? null);
  const isMyTurn = mySeat?.status === "active" && me !== null && activeIndex === me;
  const sub = phase === "playing" ? playing?.subPhase : undefined;
  const capture = playing?.pendingCapture;
  const attacking = isMyTurn && sub === "attack" && !capture;
  const fortifying = isMyTurn && sub === "fortify";

  // A pick only counts while it is still a legal one, so nothing has to be cleared by hand.
  const mine = (id: string | null) => id !== null && me !== null && ts[id]?.ownerIndex === me;
  const source = (attacking || fortifying) && mine(pick.source) && ts[pick.source!]!.armies >= 2 ? pick.source : null;
  const target =
    source && pick.target && (attacking ? !mine(pick.target) : mine(pick.target) && pick.target !== source)
      ? pick.target
      : null;

  const legalIds = useMemo(
    () =>
      me === null || settling
        ? NO_IDS
        : computeAcceptableTerritoryIds({
            snapshot,
            myPlayerIndex: me,
            isMyTurn,
            attackFromId: attacking ? source : null,
            fortifyFrom: fortifying ? source : null,
          }),
    [snapshot, me, isMyTurn, settling, attacking, fortifying, source]
  );

  const attackTargetIds = useMemo(() => {
    if (!attacking || !source || settling) return NO_IDS;
    return new Set(TERRITORY_BY_ID[source]!.adjacency.filter((id) => ts[id]?.ownerIndex !== me));
  }, [attacking, source, settling, ts, me]);

  const threatenedIds = useMemo(() => {
    if (snapshot.gameRules?.showThreatIndicators !== true || phase !== "playing" || me === null) return NO_IDS;
    return new Set(
      TERRITORIES.filter((t) => {
        if (ts[t.id]?.ownerIndex !== me) return false;
        const held = ts[t.id]!.armies;
        return t.adjacency.some((a) => {
          const o = ts[a]?.ownerIndex ?? -1;
          return o >= 0 && o !== me && ts[a]!.armies - held >= 2;
        });
      }).map((t) => t.id)
    );
  }, [snapshot.gameRules?.showThreatIndicators, phase, me, ts]);

  const amountMax = capture ? capture.maxMove : source ? ts[source]!.armies - 1 : 1;
  const amountMin = capture ? capture.minMove : 1;
  const amountKey = capture ? `capture:${capture.fromTerritoryId}:${capture.toTerritoryId}` : `move:${source}:${target}`;
  // Most moves are "everyone goes", so start there.
  const chosen = Math.min(amountMax, Math.max(amountMin, amount.key === amountKey ? amount.value : amountMax));

  const attack = useCallback(
    (from: string, to: string) => {
      const free = (ts[to]?.ownerIndex ?? -1) < 0;
      send({ type: keepRolling && !free ? "turboAttack" : "attack", fromTerritoryId: from, toTerritoryId: to });
      setPick({ source: from, target: to });
    },
    [keepRolling, send, ts]
  );

  const onTerritoryClick = (id: string) => {
    if (!isMyTurn || settling) return;
    if (phase === "setupClaim" && legalIds.has(id)) {
      send({ type: "claimTerritory", territoryId: id, count: 1 });
    } else if (phase === "setupDeploy" && legalIds.has(id)) {
      send({ type: "placeSetupArmy", territoryId: id });
    } else if (sub === "reinforce" && legalIds.has(id) && !mustTradeCards) {
      const count = placeCount(placeStep, playing!.reinforcementsRemaining);
      if (count > 0) send({ type: "deployReinforcement", territoryId: id, count });
    } else if (attacking) {
      if (source && attackTargetIds.has(id)) {
        // A mouse is precise, so one click attacks. A thumb picks first and confirms.
        if (!mobile || target === id) attack(source, id);
        else setPick({ source, target: id });
      } else if (id === source) setPick(NO_PICK);
      else if (legalIds.has(id)) setPick({ source: id, target: null });
    } else if (fortifying) {
      if (id === source) setPick(NO_PICK);
      else if (source && legalIds.has(id)) setPick({ source, target: id });
      else if (legalIds.has(id)) setPick({ source: id, target: null });
    }
  };

  const hand = dossier?.hand ?? [];
  const cardsOn = snapshot.gameRules?.cardsEnabled === true;
  const missionsOn = snapshot.gameRules?.winCondition === "missions";
  const mustTradeCards = cardsOn && sub === "reinforce" && isMyTurn && hand.length >= FORCED_TRADE_HAND;

  // The latest battle stays on show until the board moves on.
  const latest = batches[batches.length - 1];
  const hasCombat = Boolean(snapshot.lastCombat);
  const battle = useMemo(() => (hasCombat ? lastBattle(batches) : null), [batches, hasCombat]);

  useBoardFeel(batches, me);

  // Call out turns, knockouts, and new cards once the dice have settled.
  const [news, setNews] = useState<TableNews | null>(null);
  const latestSnapshot = useRef(snapshot);
  useEffect(() => {
    latestSnapshot.current = snapshot;
  });
  useEffect(() => {
    if (!latest) return;
    const item = newsFrom(latest, latestSnapshot.current, me);
    if (!item) return;
    const show = window.setTimeout(() => setNews(item), latest.revealMs);
    const hide = window.setTimeout(() => setNews((n) => (n?.id === item.id ? null : n)), latest.revealMs + NEWS_MS);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
      setNews(null);
    };
  }, [latest, me]);

  // A knock on the table when you lose armies.
  const battleSeq = battle?.seq ?? 0;
  const lostArmies = localBattleOutcome(snapshot.lastCombat, me) === "lose";
  useEffect(() => {
    if (battleSeq === 0 || settling || !lostArmies || reduced) return;
    void shake.start({ x: [0, -8, 7, -5, 3, 0], y: [0, 4, -4, 2, 0, 0], transition: { duration: 0.36 } });
  }, [battleSeq, settling, lostArmies, reduced, shake]);

  const focus = useMemo((): BoardFocus => {
    const action = (ids: string[]) => ({ key: `${latest?.seq ?? 0}:${ids.join()}`, ids, tapped: false });
    if (settling && battle) return action([battle.move.from, battle.move.to]);
    if (capture) return action([capture.fromTerritoryId, capture.toTerritoryId]);
    if (source) {
      const ids = target ? [source, target] : [source];
      return { key: `tap:${ids.join()}`, ids, tapped: true };
    }
    // Your own moves happen where you tapped, so only other players' moves pull the map.
    return action((latest?.moves ?? []).flatMap((m) => regionsToWatch(m, me)));
  }, [settling, battle, capture, source, target, latest, me]);

  const seated = mySeat?.status === "active" || mySeat?.status === "disconnected";
  const iconButton = "btn btn-icon";
  const cardsButton = (cardsOn || missionsOn) && seated && (
    <motion.button
      key={hand.length}
      type="button"
      onClick={() => setCardsOpen(true)}
      initial={reduced || hand.length === 0 ? false : { scale: 1.3, rotate: -8 }}
      animate={{ scale: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 12 }}
      className="btn btn-sm"
      aria-label={cardsOn ? `Your cards, ${hand.length} in hand` : "Your mission"}
    >
      <Layers className="h-5 w-5" aria-hidden />
      {cardsOn ? (mobile ? hand.length : `Your cards (${hand.length})`) : mobile ? null : "Your mission"}
    </motion.button>
  );

  const board = (
    <RiskBoardMap
      players={snapshot.players}
      territoryState={shown}
      myPlayerIndex={me}
      legalIds={mustTradeCards ? NO_IDS : legalIds}
      sourceId={capture && isMyTurn && !settling ? capture.fromTerritoryId : source}
      targetId={capture && isMyTurn && !settling ? capture.toTerritoryId : target}
      attackTargetIds={attackTargetIds}
      threatenedIds={threatenedIds}
      batches={batches}
      focus={focus}
      mobile={mobile}
      activeEmotes={emoteFeed}
      onTerritoryClick={onTerritoryClick}
    />
  );

  const strip = (
    <PlayerStrip
      snapshot={snapshot}
      territoryState={shown}
      myPlayerIndex={me}
      activeIndex={activeIndex}
      activeEmotes={emoteFeed}
      onOpen={() => setPlayersOpen(true)}
      compact={mobile}
    />
  );

  const panel = (
    <BattlePanel
      snapshot={snapshot}
      myPlayerIndex={me}
      isMyTurn={isMyTurn}
      compact={mobile}
      battle={battle}
      settling={settling}
      sourceId={source}
      targetId={target}
      hasLegalPick={legalIds.size > 0}
      mustTradeCards={mustTradeCards}
      onOpenCards={() => setCardsOpen(true)}
      placeStep={placeStep}
      onPlaceStep={setPlaceStep}
      keepRolling={keepRolling}
      onKeepRolling={setKeepRolling}
      onAttack={() => source && target && attack(source, target)}
      onEndAttacks={() => {
        setPick(NO_PICK);
        send({ type: "endAttacks" });
      }}
      amount={chosen}
      onAmount={(value) => setAmount({ key: amountKey, value })}
      onConfirmCapture={() => {
        if (!capture) return;
        send({
          type: "confirmCaptureMove",
          fromTerritoryId: capture.fromTerritoryId,
          toTerritoryId: capture.toTerritoryId,
          count: chosen,
        });
        // Press on from the new region if there is anything left to hit.
        const next = capture.toTerritoryId;
        const canGoOn = chosen >= 2 && TERRITORY_BY_ID[next]!.adjacency.some((id) => ts[id]?.ownerIndex !== me);
        setPick(canGoOn ? { source: next, target: null } : NO_PICK);
      }}
      onFortify={() => {
        if (!source || !target) return;
        send({ type: "fortify", fromTerritoryId: source, toTerritoryId: target, count: chosen });
        setPick(NO_PICK);
      }}
      fortifyMax={amountMax}
      onEndTurn={() => {
        setPick(NO_PICK);
        send({ type: "endFortify" });
      }}
      onOpenResults={onOpenResults}
    />
  );

  return (
    <>
      <h1 className="sr-only">Conqr.net match</h1>
      {mobile ? (
        <div className="flex min-h-0 flex-1 flex-col sideways:flex-row">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            {strip}
            <motion.div animate={shake} className="relative min-h-0 flex-1">
              <div className="absolute inset-0">{board}</div>
              <div className="absolute bottom-3 right-3 z-10 flex flex-col items-end gap-3">
                {cardsButton}
                {seated && <EmoteButton onSelect={onSendEmote} />}
              </div>
              <button type="button" onClick={onOpenTutorial} className={`${iconButton} absolute left-3 top-3`} aria-label="How to play">
                <HelpCircle className="h-5 w-5" aria-hidden />
              </button>
              <TableToast news={news} />
            </motion.div>
          </div>
          {panel}
        </div>
      ) : (
        <div className="mx-auto flex w-full max-w-[88rem] flex-1 flex-col px-6 pb-6">
          <div className="relative z-20 flex min-h-12 items-center justify-between gap-4">
            <PhaseTabs snapshot={snapshot} compact={false} />
            <div className="flex items-center gap-3">
              {cardsButton}
              {seated && <EmoteButton onSelect={onSendEmote} opens="down" />}
              <button type="button" onClick={onOpenTutorial} className={iconButton} aria-label="How to play">
                <HelpCircle className="h-5 w-5" aria-hidden />
              </button>
            </div>
          </div>
          <motion.div
            animate={shake}
            className="relative mx-auto w-full max-lg:my-auto lg:-mt-10"
            // As large as the window allows while the controls stay on screen.
            style={{ maxWidth: "max(44rem, calc((100dvh - 19.5rem) * 1.91))" }}
          >
            {board}
            <TableToast news={news} />
          </motion.div>
          <div className="relative z-10 mt-auto grid items-end gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,36rem)]">
            {strip}
            {panel}
          </div>
        </div>
      )}

      {sub !== undefined && (sub === "spin" || sub === "reinforce") && (
        <ReinforcementSpinWheel
          subPhase={sub}
          lastSpinBonus={playing?.lastSpinBonus}
          revision={snapshot.revision}
          isMyTurn={isMyTurn}
          onResolveSpin={() => send({ type: "resolveBonusSpin" })}
        />
      )}
      <CardsDialog
        open={cardsOpen}
        onClose={() => setCardsOpen(false)}
        snapshot={snapshot}
        hand={hand}
        mission={dossier?.mission}
        canTrade={isMyTurn && sub === "reinforce"}
        onTrade={onTradeCards}
      />
      <PlayersDialog
        open={playersOpen}
        onClose={() => setPlayersOpen(false)}
        snapshot={snapshot}
        myPlayerIndex={me}
        mutedSeats={mutedSeats}
        onToggleMute={(i) =>
          setMutedSeats((prev) => {
            const next = new Set(prev);
            if (!next.delete(i)) next.add(i);
            return next;
          })
        }
        canForfeit={mySeat?.status === "active" && phase !== "ended"}
        onForfeit={() => send({ type: "forfeit" })}
      />
    </>
  );
}

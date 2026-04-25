import type { RoomSnapshot } from "@/types/game-room";

export type MobileBattleGuidanceInput = {
  snapshot: RoomSnapshot;
  myPlayerIndex: number | null;
  isMyTurn: boolean;
  attackFromId: string | null;
  fortifyFromId: string | null;
  fortifyToId: string | null;
  fortifyMax: number;
};

export type MobileGuidanceOptionTone = "primary" | "success" | "danger" | "warning" | "muted";

export type MobileGuidanceOption = {
  label: string;
  tone: MobileGuidanceOptionTone;
};

export type MobileTurnAck = {
  title: string;
  message: string;
  cta: string;
  tone: "success" | "warning" | "danger" | "neutral";
};

export type MobileBattleGuidance = {
  title: string;
  subtitle: string;
  stateLabel: string;
  primaryAction: string;
  secondaryAction?: string;
  options: MobileGuidanceOption[];
  mapHint: string;
  ack?: MobileTurnAck;
};

function activeLabel(snapshot: RoomSnapshot): string {
  const activeIdx = snapshot.setup?.activePlayerIndex ?? snapshot.playing?.activePlayerIndex;
  const activePlayer =
    typeof activeIdx === "number" ? snapshot.players[activeIdx] : undefined;
  return activePlayer?.displayName?.trim() || `Player ${(activeIdx ?? 0) + 1}`;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return n === 1 ? one : many;
}

function waitingGuidance(title: string, subtitle: string, stateLabel = "Waiting"): MobileBattleGuidance {
  return {
    title,
    subtitle,
    stateLabel,
    primaryAction: "Watch the board. Your controls will unlock when your turn begins.",
    options: [{ label: "Spectate", tone: "muted" }],
    mapHint: "Waiting for the active player",
  };
}

/** Short coach copy for the mobile map dock (desktop uses full `GameTurnBanner` + `GameHUD` text). */
export function getMobileBattleGuidance(input: MobileBattleGuidanceInput): MobileBattleGuidance {
  const { snapshot, isMyTurn, attackFromId, fortifyFromId, fortifyToId, fortifyMax } = input;
  const { phase, playing, setup, winnerIndex } = snapshot;
  const activeIdx = setup?.activePlayerIndex ?? playing?.activePlayerIndex;
  const label = activeLabel(snapshot);

  if (phase === "ended") {
    const w =
      winnerIndex !== null && winnerIndex !== undefined
        ? snapshot.players[winnerIndex]?.displayName?.trim() || `Player ${winnerIndex + 1}`
        : null;
    return {
      title: "Mission complete",
      subtitle: w ? `Victory: ${w}` : "Match ended.",
      stateLabel: "Game over",
      primaryAction: w ? `${w} controls the board.` : "The match has ended with no winner.",
      secondaryAction: "Review final standings or wait for the host to start another match.",
      options: [{ label: "Final standings", tone: "primary" }],
      mapHint: "Match complete",
    };
  }

  if (phase === "setupClaim" && setup && typeof activeIdx === "number") {
    const left = setup.deployRemaining[activeIdx] ?? 0;
    if (isMyTurn) {
      return {
        title: "Claim territory",
        subtitle: `You have ${left} ${plural(left, "placement")} left. Tap unclaimed land or your own regions to stack.`,
        stateLabel: "Setup claim",
        primaryAction: "Tap a green region to place a starting army.",
        secondaryAction: "Unclaimed regions and your own regions are legal. The turn passes when your setup placements are spent.",
        options: [
          { label: "Green: claim or stack", tone: "success" },
          { label: `${left} left`, tone: "warning" },
        ],
        mapHint: "Green regions are legal setup taps",
        ack: {
          title: "Your setup turn",
          message: "Claim an open territory or stack one of your own. Green highlights show every legal tap.",
          cta: "Start setup",
          tone: "success",
        },
      };
    }
    return waitingGuidance("Setup: claiming", `${label} is placing (${left} left for this seat).`, "Setup claim");
  }

  if (phase === "setupDeploy" && setup && typeof activeIdx === "number") {
    const left = setup.deployRemaining[activeIdx] ?? 0;
    if (isMyTurn) {
      return {
        title: "Placing Troops",
        subtitle: `Place ${left} ${plural(left, "army", "armies")} on regions you own (one tap = +1).`,
        stateLabel: "Setup deploy",
        primaryAction: "Tap a green owned region to add one army.",
        secondaryAction: "When every player finishes setup reserves, live play begins.",
        options: [
          { label: "Green: owned regions", tone: "success" },
          { label: `${left} to place`, tone: "warning" },
        ],
        mapHint: "Green owned regions can receive reserves",
        ack: {
          title: "Deploy your reserves",
          message: "Place your remaining setup armies on territories you control. Each tap commits one army.",
          cta: "Place troops",
          tone: "success",
        },
      };
    }
    return waitingGuidance("Setup: reserves", `${label} is deploying reserves (${left} left).`, "Setup deploy");
  }

  if (phase !== "playing" || !playing) {
    return waitingGuidance("Operations", "Waiting for the match to continue.", "Paused");
  }

  if (playing.pendingCapture && isMyTurn) {
    const pc = playing.pendingCapture;
    return {
      title: "Troop commitment",
      subtitle: `Move ${pc.minMove}–${pc.maxMove} armies onto the captured region, then confirm below.`,
      stateLabel: "Capture required",
      primaryAction: "Choose how many armies move into the captured territory.",
      secondaryAction: "Attacks and end-phase actions are paused until this capture move is confirmed.",
      options: [
        { label: "Confirm required", tone: "danger" },
        { label: `${pc.minMove}-${pc.maxMove} armies`, tone: "warning" },
      ],
      mapHint: "Confirm the capture move in the panel",
      ack: {
        title: "Territory captured",
        message: "Before you can keep attacking, choose how many armies move into the captured region.",
        cta: "Move armies",
        tone: "danger",
      },
    };
  }

  if (!isMyTurn) {
    const sub = playing.subPhase;
    const seat = typeof activeIdx === "number" ? `Seat P${activeIdx + 1}` : "";
    if (sub === "spin") {
      return waitingGuidance("Bonus spin", `${label} is resolving their reinforcement wheel. ${seat}`, "Bonus spin");
    }
    if (sub === "reinforce") {
      return waitingGuidance(
        "Reinforcements",
        `${label} is placing troops (${playing.reinforcementsRemaining} remaining). ${seat}`,
        "Reinforce"
      );
    }
    if (sub === "attack") {
      return waitingGuidance("Attack phase", `${label} is attacking. ${seat}`, "Attack");
    }
    if (sub === "fortify") {
      return waitingGuidance("Fortify", `${label} is moving armies between friendly regions. ${seat}`, "Fortify");
    }
    return waitingGuidance("Operations", `${label}'s turn. ${seat}`);
  }

  // isMyTurn && playing
  switch (playing.subPhase) {
    case "spin":
      return {
        title: "Bonus spin",
        subtitle:
          "Spin the wheel for bonus troops. After it resolves, this panel will show your full reinforcement total.",
        stateLabel: "Bonus spin",
        primaryAction: "Spin the reinforcement wheel to continue your turn.",
        secondaryAction: "The map unlocks after the spin adds bonus troops to your reinforcement pool.",
        options: [{ label: "Spin to continue", tone: "primary" }],
        mapHint: "Spin first, then place troops",
        ack: {
          title: "Bonus spin available",
          message: "You earned a reinforcement wheel. Spin now, then place your total troops.",
          cta: "Spin wheel",
          tone: "warning",
        },
      };
    case "reinforce": {
      const n = playing.reinforcementsRemaining;
      return {
        title: n > 0 ? `Deploy reinforcements (${n})` : "Deploy reinforcements",
        subtitle:
          n > 0
            ? `${n} ${plural(n, "troop")} to place. Tap your own regions once per army.`
            : "No troops left to deploy. Attack options are now available.",
        stateLabel: "Reinforce",
        primaryAction:
          n > 0
            ? "Tap any green owned region to place one troop."
            : "Choose a green attack source or end attacks to move to fortify.",
        secondaryAction:
          n > 0
            ? "Spend every reinforcement before attacks unlock."
            : "Attack is optional. Ending attacks takes you to your final fortify step.",
        options:
          n > 0
            ? [
                { label: "Green: reinforce", tone: "success" },
                { label: `${n} left`, tone: "warning" },
              ]
            : [
                { label: "Attack available", tone: "danger" },
                { label: "End attacks optional", tone: "warning" },
              ],
        mapHint: n > 0 ? "Green owned regions can receive troops" : "Attack or end attacks",
        ack: {
          title: "Your turn: reinforce",
          message:
            n > 0
              ? `Place ${n} ${plural(n, "troop")} before attacking. Green regions are your valid reinforcement targets.`
              : "Reinforcements are complete. You can attack or move toward fortifying.",
          cta: n > 0 ? "Deploy troops" : "Continue",
          tone: "success",
        },
      };
    }
    case "attack":
      if (!attackFromId) {
        return {
          title: "Attack phase",
          subtitle:
            "Choose where to attack from. Tap your region with 2+ armies that borders an enemy or unclaimed land.",
          stateLabel: "Attack",
          primaryAction: "Tap a green territory to choose your attacking source.",
          secondaryAction: "Only territories with 2+ armies and an adjacent target are highlighted. You can also end attacks.",
          options: [
            { label: "Green: attack from", tone: "success" },
            { label: "End attacks", tone: "warning" },
          ],
          mapHint: "Green regions can attack",
          ack: {
            title: "Attack phase",
            message:
              "Pick a green territory to attack from, or end attacks if you want to skip combat this turn.",
            cta: "Choose attacker",
            tone: "danger",
          },
        };
      }
      return {
        title: "Choose target",
        subtitle: "Tap an adjacent enemy region (or unclaimed) to attack. Tap another green source to switch.",
        stateLabel: "Attack target",
        primaryAction: "Tap a red adjacent target to attack.",
        secondaryAction: "The selected source glows. Tap it again to cancel, or tap another green source to attack from there instead.",
        options: [
          { label: "Green: attack sources", tone: "success" },
          { label: "Red: valid targets", tone: "danger" },
          { label: "Tap source to cancel", tone: "muted" },
        ],
        mapHint: "Red regions are valid attack targets",
      };
    case "fortify": {
      if (fortifyFromId && fortifyToId && fortifyMax > 0) {
        return {
          title: "Execute fortify",
          subtitle: "Adjust armies if needed, then confirm the move below.",
          stateLabel: "Fortify confirm",
          primaryAction: "Set the army count and tap Execute fortify.",
          secondaryAction: "This is your final movement step before the turn can pass.",
          options: [
            { label: "Confirm move", tone: "primary" },
            { label: `${fortifyMax} max`, tone: "warning" },
          ],
          mapHint: "Confirm fortify in the panel",
        };
      }
      if (fortifyFromId && !fortifyToId) {
        return {
          title: "Choose destination",
          subtitle: "Tap a connected friendly territory to receive the move.",
          stateLabel: "Fortify",
          primaryAction: "Tap a green connected friendly destination.",
          secondaryAction: "Tap the source again to cancel, or end turn if you do not want to fortify.",
          options: [
            { label: "Green: reachable allies", tone: "success" },
            { label: "End turn", tone: "warning" },
          ],
          mapHint: "Green regions can receive the move",
        };
      }
      if (fortifyFromId && fortifyMax === 0) {
        return {
          title: "Pick another source",
          subtitle: "That region only has one army. Choose a source with 2+ armies or end your turn.",
          stateLabel: "Fortify",
          primaryAction: "Pick a different green source with more than one army.",
          secondaryAction: "You can skip fortify and end your turn at any time.",
          options: [
            { label: "Need 2+ armies", tone: "warning" },
            { label: "End turn", tone: "success" },
          ],
          mapHint: "Choose a stronger source or end turn",
        };
      }
      return {
        title: "Fortify",
        subtitle: "Tap a source with 2+ armies, then a connected friendly region.",
        stateLabel: "Fortify",
        primaryAction: "Optionally move armies between connected friendly territories.",
        secondaryAction: "Fortify is optional. End turn if no move helps your position.",
        options: [
          { label: "Green: friendly regions", tone: "success" },
          { label: "End turn", tone: "warning" },
        ],
        mapHint: "Green regions are fortify options",
        ack: {
          title: "Final step: fortify",
          message: "You may move armies between connected friendly territories, or end your turn now.",
          cta: "Review fortify",
          tone: "success",
        },
      };
    }
    default:
      return {
        title: "Your turn",
        subtitle: "Use the controls below and tap the map.",
        stateLabel: "Your turn",
        primaryAction: "Use the highlighted options to continue.",
        options: [{ label: "Map actions", tone: "primary" }],
        mapHint: "Tap highlighted regions",
      };
  }
}

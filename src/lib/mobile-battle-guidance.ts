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

function activeLabel(snapshot: RoomSnapshot): string {
  const activeIdx = snapshot.setup?.activePlayerIndex ?? snapshot.playing?.activePlayerIndex;
  const activePlayer =
    typeof activeIdx === "number" ? snapshot.players[activeIdx] : undefined;
  return activePlayer?.displayName?.trim() || `Player ${(activeIdx ?? 0) + 1}`;
}

/** Short coach copy for the mobile map dock (desktop uses full `GameTurnBanner` + `GameHUD` text). */
export function getMobileBattleGuidance(input: MobileBattleGuidanceInput): { title: string; subtitle: string } {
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
    };
  }

  if (phase === "setupClaim" && setup && typeof activeIdx === "number") {
    const left = setup.deployRemaining[activeIdx] ?? 0;
    if (isMyTurn) {
      return {
        title: "Claim territory",
        subtitle: `You have ${left} placement${left === 1 ? "" : "s"} left — tap unclaimed land or your own regions to stack.`,
      };
    }
    return {
      title: "Setup — claiming",
      subtitle: `${label} is placing (${left} left for this seat).`,
    };
  }

  if (phase === "setupDeploy" && setup && typeof activeIdx === "number") {
    const left = setup.deployRemaining[activeIdx] ?? 0;
    if (isMyTurn) {
      return {
        title: "Placing Troops",
        subtitle: `Place ${left} army${left === 1 ? "" : "ies"} on regions you own (one tap = +1).`,
      };
    }
    return {
      title: "Setup — reserves",
      subtitle: `${label} is deploying reserves (${left} left).`,
    };
  }

  if (phase !== "playing" || !playing) {
    return { title: "Operations", subtitle: "Waiting for the match to continue." };
  }

  if (playing.pendingCapture && isMyTurn) {
    const pc = playing.pendingCapture;
    return {
      title: "Troop commitment",
      subtitle: `Move ${pc.minMove}–${pc.maxMove} armies onto the captured region, then confirm below.`,
    };
  }

  if (!isMyTurn) {
    const sub = playing.subPhase;
    const seat = typeof activeIdx === "number" ? `Seat P${activeIdx + 1}` : "";
    if (sub === "spin") {
      return { title: "Bonus spin", subtitle: `${label} is resolving their reinforcement wheel. ${seat}` };
    }
    if (sub === "reinforce") {
      return {
        title: "Reinforcements",
        subtitle: `${label} is placing troops (${playing.reinforcementsRemaining} remaining). ${seat}`,
      };
    }
    if (sub === "attack") {
      return { title: "Attack phase", subtitle: `${label} is attacking. ${seat}` };
    }
    if (sub === "fortify") {
      return { title: "Fortify", subtitle: `${label} is moving armies between friendly regions. ${seat}` };
    }
    return { title: "Operations", subtitle: `${label}'s turn. ${seat}` };
  }

  // isMyTurn && playing
  switch (playing.subPhase) {
    case "spin":
      return {
        title: "Bonus spin",
        subtitle:
          "Spin the wheel for bonus troops. After it resolves, this panel will show your full reinforcement total.",
      };
    case "reinforce": {
      const n = playing.reinforcementsRemaining;
      return {
        title: n > 0 ? `Deploy reinforcements (${n})` : "Deploy reinforcements",
        subtitle:
          n > 0
            ? `${n} troop${n === 1 ? "" : "s"} to place — tap your own regions once per army.`
            : "No troops left to deploy — press End attacks when ready, or continue your turn.",
      };
    }
    case "attack":
      if (!attackFromId) {
        return {
          title: "Attack phase",
          subtitle:
            "Choose where to attack from — tap your region with 2+ armies that borders an enemy or unclaimed land.",
        };
      }
      return {
        title: "Choose target",
        subtitle: "Tap an adjacent enemy region (or unclaimed) to attack. Tap your attacker again to cancel.",
      };
    case "fortify": {
      if (fortifyFromId && fortifyToId && fortifyMax > 0) {
        return {
          title: "Execute fortify",
          subtitle: "Adjust armies if needed, then confirm the move below.",
        };
      }
      if (fortifyFromId && !fortifyToId) {
        return {
          title: "Choose destination",
          subtitle: "Tap a connected friendly territory to receive the move.",
        };
      }
      if (fortifyFromId && fortifyMax === 0) {
        return {
          title: "Pick another source",
          subtitle: "That region only has one army — choose a source with 2+ armies or end your turn.",
        };
      }
      return {
        title: "Fortify",
        subtitle: "Tap a source with 2+ armies, then a connected friendly region.",
      };
    }
    default:
      return { title: "Your turn", subtitle: "Use the controls below and tap the map." };
  }
}

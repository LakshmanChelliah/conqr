import type { GamePhase } from "@/types/game-room";

export type RoomHeader = { kicker: string; title: string; subtitle: string };

export function roomHeaderCopy(phase: GamePhase | undefined): RoomHeader {
  if (!phase || phase === "lobby") {
    return {
      kicker: "Lobby",
      title: "Game room",
      subtitle:
        "Set your name and color, share the invite link, then the host starts when everyone is ready.",
    };
  }
  if (phase === "ended") {
    return {
      kicker: "Match over",
      title: "Results",
      subtitle: "Review standings or have the host return everyone to the lobby.",
    };
  }
  if (phase === "playing") {
    return {
      kicker: "In progress",
      title: "Match",
      subtitle:
        "Reinforce, attack, and fortify on the map. Only the active player can act.",
    };
  }
  if (phase === "setupDeploy") {
    return {
      kicker: "Setup",
      title: "Placing troops",
      subtitle: "",
    };
  }
  return {
    kicker: "Setup",
    title: "Claim territories",
    subtitle: "",
  };
}

export function shortRoomCode(roomId: string): string {
  const cleaned = roomId.replace(/-/g, "");
  return cleaned.slice(0, 8).toUpperCase();
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

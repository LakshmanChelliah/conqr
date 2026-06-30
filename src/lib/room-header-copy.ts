import type { GamePhase } from "@/types/game-room";

export type RoomHeader = { kicker: string; title: string; subtitle: string };

export function roomHeaderCopy(phase: GamePhase | undefined): RoomHeader {
  if (!phase || phase === "lobby") {
    return {
      kicker: "Staging area",
      title: "Operations room",
      subtitle:
        "Set your seat when you join, then share the link from the session bar. The host starts when everyone is ready.",
    };
  }
  if (phase === "ended") {
    return {
      kicker: "After action",
      title: "Debrief",
      subtitle: "Review standings or have the host return everyone to the staging area.",
    };
  }
  if (phase === "playing") {
    return {
      kicker: "Live theater",
      title: "Tactical operations",
      subtitle:
        "Reinforce, attack, and fortify on the map. Turn order is enforced: only the active commander may act.",
    };
  }
  if (phase === "setupDeploy") {
    return {
      kicker: "Deployment",
      title: "Placing Troops",
      subtitle: "",
    };
  }
  return {
    kicker: "Deployment",
    title: "Setup: place armies",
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

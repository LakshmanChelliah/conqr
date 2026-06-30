/**
 * Client-side mission helpers. Description text mirrors `party/missions.ts` —
 * the server never sends formatted prose, only structured `Mission` objects.
 */
import { CONTINENT_DISPLAY_NAME, type ContinentId } from "@/data/risk-board";
import type { Mission } from "@/types/game-room";

export function describeMission(mission: Mission, playerLabel: (idx: number) => string): string {
  switch (mission.kind) {
    case "hold_two_continents":
      return `Hold ${pretty(mission.continents[0] as ContinentId)} and ${pretty(mission.continents[1] as ContinentId)}.`;
    case "hold_two_continents_plus_one":
      return `Hold ${pretty(mission.continents[0] as ContinentId)}, ${pretty(mission.continents[1] as ContinentId)}, and any one more continent.`;
    case "hold_24_territories":
      return "Hold 24 territories — any 24.";
    case "hold_18_territories_two_armies":
      return "Hold 18 territories, each with at least 2 armies.";
    case "eliminate_seat":
      return `Eliminate ${playerLabel(mission.targetPlayerIndex)}.`;
    case "hold_three_continents":
      return "Hold any 3 continents.";
  }
}

export function shortMissionKind(mission: Mission): string {
  switch (mission.kind) {
    case "hold_two_continents":
      return "Two continents";
    case "hold_two_continents_plus_one":
      return "Two + one";
    case "hold_24_territories":
      return "24 territories";
    case "hold_18_territories_two_armies":
      return "18 fortified";
    case "eliminate_seat":
      return "Assassination";
    case "hold_three_continents":
      return "Three continents";
  }
}

function pretty(id: ContinentId): string {
  return CONTINENT_DISPLAY_NAME[id];
}

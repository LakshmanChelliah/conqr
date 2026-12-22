/**
 * Classic-style 42-territory board graph used by both the SVG map and the
 * game server: continents, adjacency, and bonus tables. The artwork for each
 * region is in `board-shapes.ts`, which only the client loads.
 *
 * Treat this as immutable game data. Engine and UI must agree on territory
 * ids; changing adjacency or ids requires coordinated server + client updates.
 */

export type ContinentId =
  | "north_america"
  | "south_america"
  | "europe"
  | "africa"
  | "asia"
  | "australia";

export type Territory = {
  id: string;
  name: string;
  continentId: ContinentId;
  adjacency: string[];
};

export const CONTINENT_BONUS: Record<ContinentId, number> = {
  north_america: 5,
  south_america: 2,
  europe: 5,
  africa: 3,
  asia: 7,
  australia: 2,
};

/** Stable order for UI (e.g. map legend): matches common geographic reading. */
export const CONTINENT_ID_ORDER: ContinentId[] = [
  "north_america",
  "south_america",
  "europe",
  "africa",
  "asia",
  "australia",
];

export const CONTINENT_DISPLAY_NAME: Record<ContinentId, string> = {
  north_america: "North America",
  south_america: "South America",
  europe: "Europe",
  africa: "Africa",
  asia: "Asia",
  australia: "Australia",
};

export function getContinentBonus(continentId: ContinentId): number {
  return CONTINENT_BONUS[continentId];
}

const ADJ: Record<string, string[]> = {
  alaska: ["northwest_territory", "alberta", "kamchatka"],
  northwest_territory: ["alaska", "greenland", "ontario", "alberta"],
  greenland: ["northwest_territory", "quebec", "iceland"],
  alberta: ["alaska", "northwest_territory", "ontario", "western_united_states"],
  ontario: ["northwest_territory", "quebec", "eastern_united_states", "western_united_states", "greenland"],
  quebec: ["ontario", "eastern_united_states", "western_united_states", "greenland"],
  western_united_states: ["alberta", "ontario", "eastern_united_states", "central_america"],
  eastern_united_states: ["western_united_states", "ontario", "quebec", "central_america"],
  central_america: ["western_united_states", "eastern_united_states", "venezuela"],
  venezuela: ["central_america", "brazil", "peru"],
  peru: ["venezuela", "brazil", "argentina"],
  brazil: ["venezuela", "peru", "argentina", "north_africa"],
  argentina: ["peru", "brazil", "south_africa"],
  iceland: ["greenland", "great_britain", "scandinavia"],
  great_britain: ["iceland", "scandinavia", "northern_europe", "western_europe"],
  scandinavia: ["iceland", "northern_europe", "ukraine"],
  ukraine: ["scandinavia", "northern_europe", "southern_europe", "ural", "afghanistan", "middle_east"],
  northern_europe: ["great_britain", "scandinavia", "western_europe", "southern_europe", "ukraine"],
  western_europe: ["great_britain", "northern_europe", "southern_europe", "north_africa"],
  southern_europe: ["western_europe", "northern_europe", "ukraine", "middle_east", "egypt", "north_africa"],
  north_africa: ["western_europe", "southern_europe", "egypt", "east_africa", "congo", "brazil"],
  egypt: ["north_africa", "east_africa", "middle_east", "southern_europe"],
  east_africa: ["north_africa", "egypt", "middle_east", "madagascar", "south_africa", "congo"],
  congo: ["north_africa", "east_africa", "south_africa"],
  south_africa: ["congo", "east_africa", "madagascar", "argentina"],
  madagascar: ["east_africa", "south_africa"],
  ural: ["ukraine", "siberia", "afghanistan", "china"],
  siberia: ["ural", "china", "mongolia", "irkutsk", "yakutsk"],
  yakutsk: ["siberia", "irkutsk", "kamchatka"],
  kamchatka: ["yakutsk", "irkutsk", "mongolia", "japan", "alaska"],
  irkutsk: ["siberia", "yakutsk", "kamchatka", "mongolia"],
  mongolia: ["siberia", "irkutsk", "kamchatka", "china", "japan"],
  japan: ["kamchatka", "mongolia"],
  afghanistan: ["ukraine", "ural", "middle_east", "china", "india"],
  middle_east: ["ukraine", "afghanistan", "india", "egypt", "east_africa"],
  india: ["middle_east", "afghanistan", "china", "siam"],
  china: ["siam", "india", "afghanistan", "ural", "siberia", "mongolia"],
  siam: ["china", "india", "indonesia"],
  indonesia: ["siam", "new_guinea", "western_australia"],
  new_guinea: ["indonesia", "western_australia", "eastern_australia"],
  western_australia: ["indonesia", "new_guinea", "eastern_australia"],
  eastern_australia: ["new_guinea", "western_australia"],
};

const META: { id: string; name: string; continentId: ContinentId }[] = [
  { id: "alaska", name: "Alaska", continentId: "north_america" },
  { id: "northwest_territory", name: "N.W. Territory", continentId: "north_america" },
  { id: "greenland", name: "Greenland", continentId: "north_america" },
  { id: "alberta", name: "Alberta", continentId: "north_america" },
  { id: "ontario", name: "Ontario", continentId: "north_america" },
  { id: "quebec", name: "Quebec", continentId: "north_america" },
  { id: "western_united_states", name: "W. United States", continentId: "north_america" },
  { id: "eastern_united_states", name: "E. United States", continentId: "north_america" },
  { id: "central_america", name: "Central America", continentId: "north_america" },
  { id: "venezuela", name: "Venezuela", continentId: "south_america" },
  { id: "peru", name: "Peru", continentId: "south_america" },
  { id: "brazil", name: "Brazil", continentId: "south_america" },
  { id: "argentina", name: "Argentina", continentId: "south_america" },
  { id: "iceland", name: "Iceland", continentId: "europe" },
  { id: "scandinavia", name: "Scandinavia", continentId: "europe" },
  { id: "ukraine", name: "Ukraine", continentId: "europe" },
  { id: "northern_europe", name: "N. Europe", continentId: "europe" },
  { id: "western_europe", name: "W. Europe", continentId: "europe" },
  { id: "southern_europe", name: "S. Europe", continentId: "europe" },
  { id: "great_britain", name: "Great Britain", continentId: "europe" },
  { id: "north_africa", name: "N. Africa", continentId: "africa" },
  { id: "egypt", name: "Egypt", continentId: "africa" },
  { id: "east_africa", name: "E. Africa", continentId: "africa" },
  { id: "congo", name: "Congo", continentId: "africa" },
  { id: "south_africa", name: "S. Africa", continentId: "africa" },
  { id: "madagascar", name: "Madagascar", continentId: "africa" },
  { id: "ural", name: "Ural", continentId: "asia" },
  { id: "siberia", name: "Siberia", continentId: "asia" },
  { id: "yakutsk", name: "Yakutsk", continentId: "asia" },
  { id: "kamchatka", name: "Kamchatka", continentId: "asia" },
  { id: "irkutsk", name: "Irkutsk", continentId: "asia" },
  { id: "mongolia", name: "Mongolia", continentId: "asia" },
  { id: "japan", name: "Japan", continentId: "asia" },
  { id: "afghanistan", name: "Afghanistan", continentId: "asia" },
  { id: "middle_east", name: "Middle East", continentId: "asia" },
  { id: "india", name: "India", continentId: "asia" },
  { id: "china", name: "China", continentId: "asia" },
  { id: "siam", name: "Siam", continentId: "asia" },
  { id: "indonesia", name: "Indonesia", continentId: "australia" },
  { id: "new_guinea", name: "New Guinea", continentId: "australia" },
  { id: "western_australia", name: "W. Australia", continentId: "australia" },
  { id: "eastern_australia", name: "E. Australia", continentId: "australia" },
];

export const TERRITORIES: Territory[] = META.map((m) => ({ ...m, adjacency: ADJ[m.id] }));

export const TERRITORY_IDS = TERRITORIES.map((t) => t.id);

export const TERRITORY_BY_ID: Record<string, Territory> = Object.fromEntries(
  TERRITORIES.map((t) => [t.id, t])
);

export const CONTINENT_TERRITORY_IDS: Record<ContinentId, string[]> = (
  [
    "north_america",
    "south_america",
    "europe",
    "africa",
    "asia",
    "australia",
  ] as const
).reduce(
  (acc, cid) => {
    acc[cid] = TERRITORIES.filter((t) => t.continentId === cid).map((t) => t.id);
    return acc;
  },
  {} as Record<ContinentId, string[]>
);

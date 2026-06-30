import { TERRITORIES, type ContinentId, type Territory } from "@/data/risk-board";

function pathCentroid(pathData: string): [number, number] {
  const nums = pathData.match(/[\d.]+/g)?.map(Number) ?? [600, 360];
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let i = 0; i + 1 < nums.length; i += 2) {
    sx += nums[i]!;
    sy += nums[i + 1]!;
    n += 1;
  }
  return n ? [sx / n, sy / n] : [600, 360];
}

function cross(o: [number, number], a: [number, number], b: [number, number]): number {
  return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
}

/** Convex hull (monotone chain); collinear points on boundary kept minimal. */
function convexHull(points: [number, number][]): [number, number][] {
  const n = points.length;
  if (n === 0) return [];
  if (n === 1) return [points[0]!];
  if (n === 2) return [points[0]!, points[1]!];

  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const lower: [number, number][] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: [number, number][] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i]!;
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return [...lower, ...upper];
}

function expandHull(hull: [number, number][], padding: number): [number, number][] {
  if (hull.length === 0) return hull;
  let cx = 0;
  let cy = 0;
  for (const [x, y] of hull) {
    cx += x;
    cy += y;
  }
  cx /= hull.length;
  cy /= hull.length;
  return hull.map(([x, y]) => {
    const dx = x - cx;
    const dy = y - cy;
    const len = Math.hypot(dx, dy) || 1;
    return [x + (dx / len) * padding, y + (dy / len) * padding] as [number, number];
  });
}

function pointsToSvgPath(pts: [number, number][]): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) {
    const [x, y] = pts[0]!;
    const r = 48;
    return `M ${x - r} ${y} A ${r} ${r} 0 1 1 ${x + r} ${y} A ${r} ${r} 0 1 1 ${x - r} ${y} Z`;
  }
  const [x0, y0] = pts[0]!;
  const rest = pts
    .slice(1)
    .map(([x, y]) => `L ${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
  return `M ${x0.toFixed(1)} ${y0.toFixed(1)} ${rest} Z`;
}

function hullForTerritories(territories: Territory[]): string {
  const pts = territories.map((t) => pathCentroid(t.pathData));
  if (pts.length === 0) return "";
  if (pts.length === 2) {
    const [a, b] = pts as [[number, number], [number, number]];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const px = (-dy / len) * 20;
    const py = (dx / len) * 20;
    return pointsToSvgPath([
      [a[0] + px, a[1] + py],
      [b[0] + px, b[1] + py],
      [b[0] - px, b[1] - py],
      [a[0] - px, a[1] - py],
    ]);
  }
  const hull = convexHull(pts);
  const padded = expandHull(hull, 18);
  return pointsToSvgPath(padded);
}

/**
 * Map underlay tints — sepia-warm overlays sitting on aged parchment.
 *
 * Each continent gets its own ink wash so the eye can group territories at a
 * glance without the high-saturation neon used in the command palette.
 */
export const CONTINENT_FILL: Record<ContinentId, string> = {
  north_america: "rgba(176, 96, 38, 0.22)",
  south_america: "rgba(120, 84, 38, 0.22)",
  europe: "rgba(150, 86, 60, 0.22)",
  africa: "rgba(184, 138, 50, 0.24)",
  asia: "rgba(140, 60, 38, 0.22)",
  australia: "rgba(96, 110, 56, 0.22)",
};

export const CONTINENT_STROKE: Record<ContinentId, string> = {
  north_america: "rgba(110, 60, 22, 0.55)",
  south_america: "rgba(80, 52, 22, 0.55)",
  europe: "rgba(100, 56, 36, 0.55)",
  africa: "rgba(130, 92, 28, 0.55)",
  asia: "rgba(110, 40, 20, 0.55)",
  australia: "rgba(70, 84, 36, 0.55)",
};

const CONTINENT_ORDER: ContinentId[] = [
  "australia",
  "asia",
  "europe",
  "africa",
  "south_america",
  "north_america",
];

/** Precomputed hull paths per continent (aligned to territory hex layout). */
export const CONTINENT_UNDERLAY_LAYERS: {
  continentId: ContinentId;
  d: string;
  fill: string;
  stroke: string;
}[] = CONTINENT_ORDER.map((continentId) => {
  const list = TERRITORIES.filter((t) => t.continentId === continentId);
  return {
    continentId,
    d: hullForTerritories(list),
    fill: CONTINENT_FILL[continentId],
    stroke: CONTINENT_STROKE[continentId],
  };
});

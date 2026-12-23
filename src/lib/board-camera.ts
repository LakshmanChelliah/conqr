/**
 * Decides where a phone's map should scroll so the player can watch an action.
 *
 * "In view" means the whole action is clear of the screen edge and the floating
 * buttons: a stack peeking in at the edge still counts as missed.
 */
import { BOARD_SHAPES } from "@/data/board-shapes";

type Spot = { left: number; top: number };
type Box = { x0: number; y0: number; x1: number; y1: number };

/** Room an action needs around a region's stack for the tile, labels, and effects, in board units. */
const REACH = { left: 46, right: 46, up: 56, down: 40 };

/** Screen edges kept clear of the action: the buttons float over the top and the right. */
export const CAMERA_INSET = { left: 16, right: 72, top: 60, bottom: 12 };

/** A region the player just tapped was plainly visible, so moving the map would only upset the next tap. */
const TAPPED_MARGIN = 24;

export type CameraView = {
  /** Where the map is, or is already heading. */
  at: Spot;
  width: number;
  height: number;
  /** Screen pixels per board unit. */
  scale: number;
  /** Furthest the map can scroll each way. */
  max: Spot;
  /** Board coordinates of the map's top left corner. */
  origin: { x: number; y: number };
};

/** One axis: centre the whole action if it fits, otherwise keep its last region clear. */
function place(all: [number, number], last: [number, number], near: number, far: number, size: number): number {
  const room = size - near - far;
  const mid = near + room / 2;
  const at = (all[0] + all[1]) / 2 - mid;
  if (all[1] - all[0] <= room) return at;
  if (last[1] - last[0] > room) return (last[0] + last[1]) / 2 - mid;
  return Math.min(Math.max(at, last[1] - size + far), last[0] - near);
}

/** Where to scroll to show `ids` (the last one matters most), or null if they can be seen already. */
export function cameraMove(ids: readonly string[], view: CameraView, tapped = false): Spot | null {
  if (ids.length === 0 || view.width === 0) return null;
  const { scale, origin, at, width, height, max } = view;
  const boxes = ids.map((id): Box => {
    const { cx, cy } = BOARD_SHAPES[id]!;
    const x = cx - origin.x;
    const y = cy - origin.y;
    return {
      x0: (x - REACH.left) * scale,
      x1: (x + REACH.right) * scale,
      y0: (y - REACH.up) * scale,
      y1: (y + REACH.down) * scale,
    };
  });
  const last = boxes[boxes.length - 1]!;

  if (tapped) {
    const seen = ids.every((id) => {
      const x = (BOARD_SHAPES[id]!.cx - origin.x) * scale - at.left;
      const y = (BOARD_SHAPES[id]!.cy - origin.y) * scale - at.top;
      return x >= TAPPED_MARGIN && x <= width - TAPPED_MARGIN && y >= TAPPED_MARGIN && y <= height - TAPPED_MARGIN;
    });
    if (seen) return null;
  }

  const x: [number, number] = [Math.min(...boxes.map((b) => b.x0)), Math.max(...boxes.map((b) => b.x1))];
  const y: [number, number] = [Math.min(...boxes.map((b) => b.y0)), Math.max(...boxes.map((b) => b.y1))];
  const inset = CAMERA_INSET;
  const clearX = x[0] - at.left >= inset.left && x[1] - at.left <= width - inset.right;
  const clearY = y[0] - at.top >= inset.top && y[1] - at.top <= height - inset.bottom;
  const clamp = (v: number, hi: number) => Math.min(Math.max(v, 0), Math.max(0, hi));
  const next = {
    left: clearX ? at.left : clamp(place(x, [last.x0, last.x1], inset.left, inset.right, width), max.left),
    top: clearY ? at.top : clamp(place(y, [last.y0, last.y1], inset.top, inset.bottom, height), max.top),
  };
  // Already as close as the edge of the board allows.
  return Math.abs(next.left - at.left) < 2 && Math.abs(next.top - at.top) < 2 ? null : next;
}

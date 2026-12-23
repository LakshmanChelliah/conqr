import { describe, expect, it } from "vitest";
import { BOARD_SHAPES } from "../src/data/board-shapes";
import { TERRITORIES, TERRITORY_IDS } from "../src/data/risk-board";
import { CAMERA_INSET, cameraMove, type CameraView } from "../src/lib/board-camera";
import { regionsToWatch } from "../src/lib/board-moves";

const origin = { x: -34, y: -38 };
const BOARD = { w: 1268, h: 664 };

/** A phone's map area, with the board scrolled to `at`. */
function phone(at: { left: number; top: number }, width = 390, height = 560): CameraView {
  const scale = 1;
  return {
    at,
    width,
    height,
    scale,
    origin,
    max: { left: BOARD.w * scale + CAMERA_INSET.right - width, top: BOARD.h * scale - height },
  };
}

function onScreen(id: string, at: { left: number; top: number }) {
  return { x: BOARD_SHAPES[id]!.cx - origin.x - at.left, y: BOARD_SHAPES[id]!.cy - origin.y - at.top };
}

describe("cameraMove", () => {
  it("moves when the action is only just on screen", () => {
    const x = BOARD_SHAPES.brazil!.cx - origin.x;
    for (const left of [x - 390 + 50, x - 50]) {
      const next = cameraMove(["brazil"], phone({ left, top: 60 }));
      expect(next).not.toBeNull();
      expect(onScreen("brazil", next!).x).toBeGreaterThan(100);
      expect(onScreen("brazil", next!).x).toBeLessThan(290);
    }
  });

  it("stays put when the action is already in clear view", () => {
    const at = { left: BOARD_SHAPES.brazil!.cx - origin.x - 170, top: 60 };
    expect(cameraMove(["brazil"], phone(at))).toBeNull();
  });

  it("does not shift the map under a region the player just tapped", () => {
    const at = { left: BOARD_SHAPES.brazil!.cx - origin.x - 340, top: 60 };
    expect(cameraMove(["brazil"], phone(at), true)).toBeNull();
    expect(cameraMove(["brazil"], phone(at))).not.toBeNull();
  });

  it("can bring every region clear of the edges and the buttons on the right", () => {
    for (const [w, h] of [[390, 560], [320, 380], [540, 330]] as const) {
      for (const id of TERRITORY_IDS) {
        const far = { left: BOARD_SHAPES[id]!.cx > 600 ? 0 : 900, top: 0 };
        const at = cameraMove([id], phone(far, w, h)) ?? far;
        const { x, y } = onScreen(id, at);
        expect(x, id).toBeGreaterThan(24);
        expect(x, id).toBeLessThanOrEqual(w - CAMERA_INSET.right - 20);
        expect(y, id).toBeGreaterThan(24);
        expect(y, id).toBeLessThan(h - 24);
      }
    }
  });

  it("always shows where a battle lands, even when both ends cannot fit", () => {
    for (const t of TERRITORIES) {
      for (const to of t.adjacency) {
        const from = { left: 400, top: 50 };
        const { x } = onScreen(to, cameraMove([t.id, to], phone(from)) ?? from);
        expect(x, `${t.id} to ${to}`).toBeGreaterThan(24);
        expect(x, `${t.id} to ${to}`).toBeLessThanOrEqual(390 - CAMERA_INSET.right);
      }
    }
  });
});

describe("regionsToWatch", () => {
  it("follows other players' moves but not the ones you tapped yourself", () => {
    expect(regionsToWatch({ kind: "claim", at: "peru", owner: 1 }, 0)).toEqual(["peru"]);
    expect(regionsToWatch({ kind: "claim", at: "peru", owner: 0 }, 0)).toEqual([]);
    expect(regionsToWatch({ kind: "march", path: ["peru", "brazil", "north_africa"], count: 2, owner: 1 }, 0)).toEqual(["peru", "north_africa"]);
  });
});

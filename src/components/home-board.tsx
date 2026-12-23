"use client";

import { MotionConfig, motion } from "framer-motion";
import { ArmyStack, BACK_TO_FRONT, BOARD_VIEW_BOX, BoardSea, BoardTiles, anchor } from "@/components/board-art";
import { seatColor } from "@/lib/player-colors";

/** A match in full swing: which seat holds each region, and with how many armies. */
const POSITION: Record<number, Record<string, number>> = {
  0: {
    alaska: 2, northwest_territory: 3, alberta: 2, ontario: 4, quebec: 2, eastern_united_states: 7,
    western_united_states: 3, central_america: 5, greenland: 6,
  },
  1: {
    iceland: 4, great_britain: 3, scandinavia: 2, northern_europe: 6, western_europe: 3, southern_europe: 4,
    ukraine: 8, north_africa: 5, egypt: 2,
  },
  2: { venezuela: 6, brazil: 3, peru: 2, argentina: 2, congo: 3, east_africa: 4, south_africa: 2, madagascar: 1 },
  3: {
    ural: 3, siberia: 2, yakutsk: 1, kamchatka: 5, irkutsk: 2, mongolia: 3, japan: 2, china: 7,
    afghanistan: 4, middle_east: 6, india: 3,
  },
  4: { siam: 5, indonesia: 3, new_guinea: 2, western_australia: 4, eastern_australia: 3 },
};

const HOLDINGS = new Map(
  Object.entries(POSITION).flatMap(([seat, regions]) =>
    Object.entries(regions).map(([id, armies]) => [id, { color: seatColor(Number(seat)), armies }] as const)
  )
);
const heldBy = (id: string) => HOLDINGS.get(id) ?? { color: seatColor(5), armies: 1 };
const colorOf = (id: string) => heldBy(id).color;

/** The real board seen from a chair at the table. The armies drop on as the page opens. */
export function HomeBoard({ className = "" }: { className?: string }) {
  return (
    // The server cannot know the motion setting, so let framer drop the movement in the browser.
    <MotionConfig reducedMotion="user">
      <div className={`home-board ${className}`}>
        <svg
          viewBox={BOARD_VIEW_BOX}
          role="img"
          aria-label="The Conqr.net board: 42 regions, five players, and their armies"
          className="block w-full overflow-visible"
        >
          <BoardSea idPrefix="home" />
          <BoardTiles colorOf={colorOf} />
          {BACK_TO_FRONT.map((id, i) => {
            const [x, y] = anchor(id);
            const { color, armies } = heldBy(id);
            return (
              <g key={id} transform={`translate(${x} ${y}) scale(1.15)`}>
                <motion.g
                  initial={{ y: -150, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 420, damping: 19, delay: 0.15 + i * 0.022, opacity: { duration: 0.1, delay: 0.15 + i * 0.022 } }}
                >
                  <ArmyStack armies={armies} color={color} />
                </motion.g>
              </g>
            );
          })}
        </svg>
      </div>
    </MotionConfig>
  );
}

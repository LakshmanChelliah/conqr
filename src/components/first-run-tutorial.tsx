"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArmyStack } from "@/components/board-art";
import { Die } from "@/components/battle-dice";
import { TableDialog } from "@/components/table-dialog";
import { SEAT_COLORS } from "@/lib/player-colors";

const [RED, BLUE] = SEAT_COLORS as [(typeof SEAT_COLORS)[number], (typeof SEAT_COLORS)[number]];

function Pile({ armies, color, x, y = 52 }: { armies: number; color: typeof RED; x: number; y?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(1.7)`}>
      <ArmyStack armies={armies} color={color} />
    </g>
  );
}

const Arrow = ({ d }: { d: string }) => (
  <path d={d} fill="none" stroke="#fff8e8" strokeWidth={5} strokeLinecap="round" strokeDasharray="0.1 11" />
);

const STEPS = [
  {
    title: "Claim the map",
    body: "Take turns tapping empty regions. When they are all taken, put your spare armies on regions you own.",
    art: (
      <>
        <Pile armies={1} color={RED} x={60} />
        <Pile armies={1} color={BLUE} x={140} />
        <Pile armies={1} color={RED} x={220} />
      </>
    ),
  },
  {
    title: "Reinforce",
    body: "Each turn starts with new armies: one for every three regions, plus a bonus for each whole continent. Tap your regions to place them.",
    art: (
      <>
        <Pile armies={3} color={RED} x={95} />
        <Arrow d="M125 42H165" />
        <Pile armies={9} color={RED} x={200} y={58} />
      </>
    ),
  },
  {
    title: "Attack",
    body: "Tap your region, then a neighbour. The tag on each neighbour is your chance of taking it. You need at least two armies to attack.",
    art: (
      <>
        <Pile armies={8} color={RED} x={70} y={58} />
        <Arrow d="M102 42Q140 8 178 42" />
        <Pile armies={3} color={BLUE} x={210} />
      </>
    ),
  },
  {
    title: "Read the dice",
    body: "Highest die meets highest die, and the lower one loses an army. Ties go to the defender.",
    art: null,
  },
  {
    title: "Move and pass",
    body: "End your attacks, then slide armies between two of your connected regions if you like. End your turn and the next player goes.",
    art: (
      <>
        <Pile armies={2} color={RED} x={70} />
        <Arrow d="M102 42H178" />
        <Pile armies={7} color={RED} x={210} y={58} />
      </>
    ),
  },
];

/** Plays the rule out: 6 beats 5, and the tie at 4 goes to the defender. */
function TutorialDice() {
  const reduced = useReducedMotion() === true;
  const [landed, setLanded] = useState(reduced);
  const dice = [
    { value: 6, color: RED, won: true },
    { value: 4, color: RED, won: false },
    { value: 5, color: BLUE, won: false },
    { value: 4, color: BLUE, won: true },
  ];
  useEffect(() => {
    const t = window.setTimeout(() => setLanded(true), 1100);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="flex items-center gap-3" aria-hidden>
      {dice.map((d, i) => (
        <div key={i} className={i === 2 ? "ml-4" : ""}>
          <Die
            index={i}
            value={d.value}
            color={d.color}
            size={46}
            roll={!reduced}
            seconds={0.8 + i * 0.06}
            fate={landed ? (d.won ? "win" : "lose") : null}
          />
        </div>
      ))}
    </div>
  );
}

/** Five cards that explain a turn. Opens once on a player's first match, and from the "?" button. */
export function FirstRunTutorial({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [at, setAt] = useState(0);
  const reduced = useReducedMotion() === true;
  const step = STEPS[at]!;
  const last = at === STEPS.length - 1;
  const close = () => {
    setAt(0);
    onClose();
  };
  return (
    <TableDialog open={open} title={step.title} onClose={close}>
      <div className="flex h-32 items-center justify-center overflow-hidden rounded-2xl bg-[#146f6d]">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={at}
            initial={reduced ? { opacity: 0 } : { opacity: 0, x: 50 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, x: -50 }}
            transition={{ duration: 0.16 }}
          >
            {step.art ? (
              <svg viewBox="0 0 280 84" className="h-28 w-[19rem] max-w-full" aria-hidden>
                {step.art}
              </svg>
            ) : (
              <TutorialDice />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      <p className="mt-4 min-h-[6.5rem] text-lg leading-snug">{step.body}</p>
      <div className="mt-3 flex items-center gap-3">
        <button type="button" onClick={() => setAt(at - 1)} disabled={at === 0} className="btn btn-quiet">
          Back
        </button>
        <span className="flex-1 text-center font-bold tabular-nums text-ink-faint">
          {at + 1} of {STEPS.length}
        </span>
        <button type="button" onClick={() => (last ? close() : setAt(at + 1))} className="btn btn-primary">
          {last ? "Play" : "Next"}
        </button>
      </div>
    </TableDialog>
  );
}

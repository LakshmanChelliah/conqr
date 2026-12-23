"use client";

import { Check, Copy } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { useCallback, useState } from "react";
import ConfettiExplosion from "react-confetti-explosion";
import { copyTextToClipboard } from "@/lib/copy-to-clipboard";
import { Meeple } from "@/components/meeple";
import { PostMatchDebrief } from "@/components/post-match-debrief";
import { TableDialog } from "@/components/table-dialog";
import { SEAT_COLORS, colorForPlayer } from "@/lib/player-colors";
import type { RoomSnapshot } from "@/types/game-room";

type Props = {
  open: boolean;
  snapshot: RoomSnapshot;
  isHost: boolean;
  isConnectionOpen: boolean;
  viewerWon: boolean;
  winnerDisplayName: string | null;
  onPlayAgain: () => void;
  /**
   * Host-only: returns the room to lobby with the next match's seed pinned to
   * the supplied string. Used by the "Replay this match" button so the
   * exact dice / card / mission outcomes can be replayed.
   */
  onRematchSameSeed?: (seed: string) => void;
  onDismiss: () => void;
};

const CONFETTI_COLORS = SEAT_COLORS.map((c) => c.face);

/**
 * Convert the engine's numeric matchSeed into a stable, short, human-friendly
 * string suitable for copying back into the seed input. Prefers the host's
 * original seed string when present so "spring-of-72" round-trips verbatim;
 * otherwise emits the seed as zero-padded hex (collision-safe with the seed
 * sanitiser's char allowlist).
 */
function formatMatchSeed(numeric: number | undefined, source: string | undefined): string {
  if (typeof source === "string" && source.length > 0) return source;
  if (typeof numeric !== "number") return "";
  return numeric.toString(16).padStart(8, "0");
}

export function GameOverModal({
  open,
  snapshot,
  isHost,
  isConnectionOpen,
  viewerWon,
  winnerDisplayName,
  onPlayAgain,
  onRematchSameSeed,
  onDismiss,
}: Props) {
  const [seedCopied, setSeedCopied] = useState(false);
  const seedString = formatMatchSeed(snapshot.matchSeed, snapshot.matchSeedSource);
  const onCopySeed = useCallback(() => {
    if (!seedString) return;
    void (async () => {
      const ok = await copyTextToClipboard(seedString);
      if (!ok) return;
      setSeedCopied(true);
      window.setTimeout(() => setSeedCopied(false), 1800);
    })();
  }, [seedString]);
  const reduced = useReducedMotion() === true;
  const winner = snapshot.winnerIndex;
  const title = viewerWon ? "You win!" : winnerDisplayName ? `${winnerDisplayName} wins` : "Nobody wins";

  return (
    <>
      {open && viewerWon && !reduced && (
        <div className="pointer-events-none fixed left-1/2 top-1/3 z-[80]">
          <ConfettiExplosion
            key={`winner-confetti-${snapshot.revision}`}
            zIndex={80}
            particleCount={140}
            force={0.62}
            duration={2800}
            width={1600}
            particleSize={13}
            colors={CONFETTI_COLORS}
          />
        </div>
      )}
      <TableDialog open={open} title={title} onClose={onDismiss} width="max-w-xl">
        {typeof winner === "number" && winner >= 0 && (
          <motion.div
            initial={reduced ? false : { y: -120, rotate: -30 }}
            animate={{ y: 0, rotate: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 12, delay: 0.1 }}
            className="mx-auto w-fit"
          >
            <Meeple color={colorForPlayer(snapshot.players, winner)} className="h-28 w-28" />
          </motion.div>
        )}
        <PostMatchDebrief snapshot={snapshot} />

        <div className="mt-6 flex flex-col gap-3">
          {isHost ? (
            <>
              <button type="button" onClick={onPlayAgain} disabled={!isConnectionOpen} className="btn btn-primary text-xl">
                Play again
              </button>
              {seedString && onRematchSameSeed && (
                <button type="button" onClick={() => onRematchSameSeed(seedString)} disabled={!isConnectionOpen} className="btn btn-quiet">
                  Replay with the same dice
                </button>
              )}
            </>
          ) : (
            <p className="font-bold text-ink-faint">The host can start another match.</p>
          )}
          <button type="button" onClick={onDismiss} className="btn btn-quiet">
            Look at the board
          </button>
        </div>

        {seedString && (
          <div className="mt-5 flex items-center justify-between gap-3">
            <p className="min-w-0 truncate text-ink-faint">
              Replay code <span className="font-extrabold text-ink-strong">{seedString}</span>
            </p>
            <button type="button" onClick={onCopySeed} className="btn btn-quiet btn-sm shrink-0">
              {seedCopied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
              {seedCopied ? "Copied" : "Copy"}
            </button>
          </div>
        )}
      </TableDialog>
    </>
  );
}

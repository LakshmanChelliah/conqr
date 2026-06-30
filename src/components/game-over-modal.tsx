"use client";

import { CheckCircle2, CircleSlash, Copy, Dices, Repeat, Trophy } from "lucide-react";
import { useCallback, useState } from "react";
import ConfettiExplosion from "react-confetti-explosion";
import { copyTextToClipboard } from "@/lib/copy-to-clipboard";
import { PostMatchDebrief } from "@/components/post-match-debrief";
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
   * the supplied string. Used by the "Rematch — same seed" button so the
   * exact dice / card / mission outcomes can be replayed.
   */
  onRematchSameSeed?: (seed: string) => void;
  onDismiss: () => void;
};

/** Sealing-wax confetti palette — keeps the celebration tonally aligned. */
const CONFETTI_COLORS = ["#9b1c1c", "#a37418", "#2c6b3a", "#5c2b66", "#1f3a8a", "#a8721a"];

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
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[color:var(--ink-strong)]/55 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-title"
    >
      {viewerWon && (
        <ConfettiExplosion
          key={`winner-confetti-${snapshot.revision}`}
          zIndex={70}
          particleCount={140}
          force={0.62}
          duration={2800}
          width={1600}
          particleSize={11}
          colors={CONFETTI_COLORS}
        />
      )}
      <div
        className={`parchment-surface-strong relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl p-6 ${
          viewerWon ? "ring-2 ring-[color:var(--wax-gold)]/55 ring-offset-2 ring-offset-[color:var(--parchment-bg)]" : ""
        }`}
      >
        <div className="relative flex flex-col">
          <div className="flex items-start gap-3">
            {viewerWon ? (
              <Trophy className="mt-0.5 h-6 w-6 shrink-0 text-[color:var(--wax-gold)]" aria-hidden />
            ) : (
              <CircleSlash className="mt-0.5 h-6 w-6 shrink-0 text-[color:var(--ink-mist)]" aria-hidden />
            )}
            <div className="min-w-0 flex-1">
              <p
                id="gameover-title"
                className="display-serif text-xl font-semibold text-[color:var(--ink-strong)] md:text-lg"
              >
                {viewerWon ? "Mission complete" : "Game over"}
              </p>
              <p className="mt-1 text-base text-[color:var(--ink-faint)] md:text-sm">
                {winnerDisplayName
                  ? `${winnerDisplayName} wins. Final standings for this room are below.`
                  : "The match ended with no winner. Final standings for this room are below."}
              </p>
            </div>
          </div>
          <ol className="mt-5 flex flex-col gap-2">
            {(snapshot.standings?.length ? snapshot.standings : []).map((row) => (
              <li
                key={`${row.rank}-${row.playerIndex}`}
                className="parchment-inset-card flex min-h-12 items-center justify-between gap-3 rounded-xl px-4 py-3 md:min-h-11"
              >
                <span className="font-mono text-base text-[color:var(--wax-red)] md:text-sm">#{row.rank}</span>
                <span className="min-w-0 flex-1 truncate text-base font-medium text-[color:var(--ink-strong)] md:text-sm">
                  {row.displayName}
                </span>
              </li>
            ))}
          </ol>
          {(!snapshot.standings || snapshot.standings.length === 0) && (
            <p className="mt-4 text-base text-[color:var(--ink-mist)] md:text-sm">No standings available.</p>
          )}

          <PostMatchDebrief snapshot={snapshot} />

          {seedString && (
            <div className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/60 px-4 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <Dices className="h-4 w-4 shrink-0 text-[color:var(--wax-gold)]" aria-hidden />
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wider text-[color:var(--ink-faint)]">Match seed</p>
                  <p className="truncate font-mono text-sm text-[color:var(--ink-strong)]">{seedString}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCopySeed}
                className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-bg)] px-3 text-xs font-medium text-[color:var(--ink-strong)] transition hover:bg-[color:var(--parchment-deep)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)]"
                aria-label={seedCopied ? "Seed copied" : "Copy match seed"}
              >
                {seedCopied ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5 text-[color:var(--wax-emerald)]" aria-hidden /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden /> Copy
                  </>
                )}
              </button>
            </div>
          )}

          <div className="mt-6 flex flex-col gap-3">
            {isHost ? (
              <>
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                  <button
                    type="button"
                    onClick={onPlayAgain}
                    disabled={!isConnectionOpen}
                    className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-[color:var(--wax-emerald)] bg-[color:var(--wax-emerald)] px-5 text-base font-semibold text-[color:var(--parchment-bg)] shadow-[0_4px_14px_-6px_rgba(44,107,58,0.45)] transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] disabled:opacity-40 md:min-h-11 md:text-sm"
                  >
                    <Repeat className="h-4 w-4" aria-hidden /> Play again
                  </button>
                  {seedString && onRematchSameSeed && (
                    <button
                      type="button"
                      onClick={() => onRematchSameSeed(seedString)}
                      disabled={!isConnectionOpen}
                      className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-[color:var(--wax-gold)] bg-[color:var(--wax-gold)]/15 px-5 text-base font-semibold text-[color:var(--wax-gold)] transition hover:bg-[color:var(--wax-gold)]/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] disabled:opacity-40 md:min-h-11 md:text-sm"
                    >
                      <Dices className="h-4 w-4" aria-hidden /> Rematch — same seed
                    </button>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-[color:var(--ink-mist)]">
                  <span className="font-medium text-[color:var(--ink-faint)]">Play again</span> returns to lobby with current settings.{" "}
                  {seedString && onRematchSameSeed && (
                    <>
                      <span className="font-medium text-[color:var(--ink-faint)]">Same seed</span> pins dice, cards,
                      missions, and bot moves to this exact match.
                    </>
                  )}
                </p>
              </>
            ) : (
              <p className="text-base text-[color:var(--ink-mist)] md:text-sm">Waiting for host to return to lobby…</p>
            )}
            <button
              type="button"
              onClick={onDismiss}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)] px-5 text-base font-medium text-[color:var(--ink-strong)] transition hover:bg-[color:var(--parchment-deep)] md:min-h-11 md:text-sm sm:w-auto sm:self-start"
            >
              Dismiss
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

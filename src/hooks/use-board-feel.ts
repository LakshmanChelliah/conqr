"use client";

import { useEffect, useRef } from "react";
import type { MoveBatch } from "@/hooks/use-board-playback";
import { playFeelSound, pulseHaptic, readFeelPrefs, type FeelKind } from "@/lib/audio-haptics";

/**
 * Sound and vibration for board moves, timed with their animations. Every move
 * makes a sound; only things that happen to this player buzz the phone.
 */
export function useBoardFeel(batches: readonly MoveBatch[], me: number | null) {
  const heard = useRef(0);
  const latest = batches[batches.length - 1];

  useEffect(() => {
    if (!latest || latest.seq <= heard.current) return;
    heard.current = latest.seq;
    const cue = (kind: FeelKind, buzz: number, afterMs = 0) => {
      const play = () => {
        const prefs = readFeelPrefs();
        if (prefs.soundOn) playFeelSound(kind);
        if (prefs.hapticsOn && buzz > 0) pulseHaptic(buzz);
      };
      if (afterMs > 0) window.setTimeout(play, afterMs);
      else play();
    };
    for (const m of latest.moves) {
      switch (m.kind) {
        case "place":
          cue("place", m.owner === me ? 10 : 0, 200);
          break;
        case "claim":
          cue("place", m.owner === me ? 12 : 0, 200);
          break;
        case "march":
          cue("march", 0);
          break;
        case "battle": {
          const involved = m.attacker === me || m.defender === me;
          cue("dice", involved ? 15 : 0);
          cue(m.captured ? "capture" : "hit", involved ? 25 : 0, latest.revealMs);
          break;
        }
        case "continent":
          cue("continent", m.owner === me ? 30 : 0, latest.revealMs + 400);
          break;
        case "out":
          cue("out", m.playerIndex === me ? 80 : 0, latest.revealMs + 200);
          break;
        case "turn":
          if (m.playerIndex === me) cue("turn", 30, latest.revealMs + 150);
          break;
        case "card":
          if (m.playerIndex === me) cue("tick", 10, latest.revealMs + 300);
          break;
        default:
          break;
      }
    }
  }, [latest, me]);
}

"use client";

import { useEffect, useRef } from "react";
import { playFeelSound, pulseHaptic, readFeelPrefs } from "@/lib/audio-haptics";
import type { EmoteEvent } from "@/hooks/use-game-socket";
import type { RoomSnapshot } from "@/types/game-room";

/**
 * Listens to authoritative snapshots + emote bursts and triggers the matching
 * procedural sound and short vibration. Each cue is gated by the user's pref
 * stored in localStorage (read on every effect run so toggles take effect
 * immediately without a remount).
 *
 * Cues are kept intentionally light — one sound per state transition — so
 * fast-paced turns never overlap into noise.
 */
export function useGameFeel({
  snapshot,
  emoteEvents,
  myPlayerIndex,
}: {
  snapshot: RoomSnapshot | null;
  emoteEvents: readonly EmoteEvent[];
  myPlayerIndex: number | null;
}) {
  const lastCombatKeyRef = useRef<string | null>(null);
  const lastSpinSeenRef = useRef<number | null>(null);
  const lastPhaseRef = useRef<string | null>(null);
  const seenEmoteKeyRef = useRef<number>(0);

  useEffect(() => {
    if (!snapshot) return;
    const prefs = readFeelPrefs();
    const lc = snapshot.lastCombat;
    if (lc) {
      const key = `${snapshot.revision}:${lc.fromTerritoryId}:${lc.toTerritoryId}:${lc.attackerLoss ?? 0}:${lc.defenderLoss ?? 0}:${String(lc.captured)}`;
      if (key !== lastCombatKeyRef.current) {
        lastCombatKeyRef.current = key;
        if (lc.attackerRolls.length > 0) {
          if (prefs.soundOn) playFeelSound("dice");
          if (prefs.hapticsOn) pulseHaptic(15);
        }
        if (lc.captured) {
          if (prefs.soundOn) playFeelSound("capture");
          if (prefs.hapticsOn) pulseHaptic(25);
        }
      }
    }

    if (snapshot.playing && typeof snapshot.playing.lastSpinBonus === "number") {
      const v = snapshot.playing.lastSpinBonus;
      if (v !== lastSpinSeenRef.current) {
        lastSpinSeenRef.current = v;
        if (prefs.soundOn) playFeelSound("continent");
      }
    } else {
      lastSpinSeenRef.current = null;
    }

    if (snapshot.phase === "ended" && lastPhaseRef.current !== "ended") {
      if (prefs.soundOn) playFeelSound("victory");
      if (prefs.hapticsOn && snapshot.winnerIndex === myPlayerIndex) pulseHaptic(60);
    }
    lastPhaseRef.current = snapshot.phase;
  }, [snapshot, myPlayerIndex]);

  useEffect(() => {
    if (emoteEvents.length === 0) return;
    const prefs = readFeelPrefs();
    const last = emoteEvents[emoteEvents.length - 1];
    if (!last || last.key <= seenEmoteKeyRef.current) return;
    seenEmoteKeyRef.current = last.key;
    if (prefs.soundOn) playFeelSound("emote");
  }, [emoteEvents]);
}

"use client";

import { useEffect, useRef } from "react";
import { playFeelSound, pulseHaptic, readFeelPrefs } from "@/lib/audio-haptics";
import type { EmoteEvent } from "@/hooks/use-game-socket";
import type { RoomSnapshot } from "@/types/game-room";

/**
 * Match-wide cues: the victory fanfare and emotes. Board moves have their own
 * cues in `use-board-feel.ts`, and the bonus wheel plays its own when it lands.
 * Prefs are read on every event so toggles take effect immediately.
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
  const lastPhaseRef = useRef<string | null>(null);
  const seenEmoteKeyRef = useRef<number>(0);

  useEffect(() => {
    if (!snapshot) return;
    const prefs = readFeelPrefs();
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

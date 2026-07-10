"use client";

import { useCallback, useEffect, useState } from "react";
import { Vibrate, Volume2, VolumeX } from "lucide-react";
import { primeAudio, readFeelPrefs, writeFeelPrefs } from "@/lib/audio-haptics";

/**
 * Two small icon buttons in the global header that toggle session-wide sound
 * and haptics. Defaults: sound on (desktop) / off (mobile), haptics on. State
 * is persisted to localStorage so the next visit honours the choice.
 */
export function FeelPrefToggle() {
  const [soundOn, setSoundOn] = useState(true);
  const [hapticsOn, setHapticsOn] = useState(true);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const prefs = readFeelPrefs();
    /* eslint-disable react-hooks/set-state-in-effect -- one-shot hydration from storage */
    setSoundOn(prefs.soundOn);
    setHapticsOn(prefs.hapticsOn);
    setHydrated(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  const toggleSound = useCallback(() => {
    setSoundOn((prev) => {
      const next = !prev;
      writeFeelPrefs({ soundOn: next, hapticsOn });
      if (next) primeAudio();
      return next;
    });
  }, [hapticsOn]);

  const toggleHaptics = useCallback(() => {
    setHapticsOn((prev) => {
      const next = !prev;
      writeFeelPrefs({ soundOn, hapticsOn: next });
      return next;
    });
  }, [soundOn]);

  if (!hydrated) {
    return <div className="flex items-center gap-2" aria-hidden />;
  }

  const base =
    "inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[color:var(--paper-stroke)] transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-red)]";

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={toggleSound}
        aria-pressed={soundOn}
        aria-label={soundOn ? "Mute sound" : "Unmute sound"}
        title={soundOn ? "Sound on" : "Sound off"}
        className={`${base} ${
          soundOn
            ? "bg-[color:var(--ops-surface)] text-[color:var(--wax-emerald)] hover:bg-[color:var(--ops-surface-muted)]"
            : "bg-[color:var(--ops-surface)] text-[color:var(--ink-faint)] hover:bg-[color:var(--ops-surface-muted)]"
        }`}
      >
        {soundOn ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
      </button>
      <button
        type="button"
        onClick={toggleHaptics}
        aria-pressed={hapticsOn}
        aria-label={hapticsOn ? "Disable haptics" : "Enable haptics"}
        title={hapticsOn ? "Haptics on" : "Haptics off"}
        className={`${base} ${
          hapticsOn
            ? "bg-[color:var(--ops-surface)] text-[color:var(--wax-red)] hover:bg-[color:var(--ops-surface-muted)]"
            : "bg-[color:var(--ops-surface)] text-[color:var(--ink-faint)] hover:bg-[color:var(--ops-surface-muted)]"
        }`}
      >
        <Vibrate className="h-4 w-4" />
      </button>
    </div>
  );
}

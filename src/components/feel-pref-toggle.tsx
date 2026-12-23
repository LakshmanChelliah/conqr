"use client";

import { useCallback, useEffect, useState } from "react";
import { Vibrate, VibrateOff, Volume2, VolumeX } from "lucide-react";
import { primeAudio, readFeelPrefs, writeFeelPrefs } from "@/lib/audio-haptics";

/** Quiet icon buttons that sit straight on the felt. */
export const HEADER_BUTTON =
  "inline-flex h-11 w-11 items-center justify-center rounded-xl text-felt-ink transition-colors hover:bg-felt-deep";

/**
 * Two small icon buttons in the global header that toggle session-wide sound
 * and haptics (the latter only on devices that can vibrate). Defaults: sound on (desktop) / off (mobile), haptics on. State
 * is persisted to localStorage so the next visit honours the choice.
 */
export function FeelPrefToggle() {
  const [soundOn, setSoundOn] = useState(true);
  const [hapticsOn, setHapticsOn] = useState(true);
  const [canVibrate, setCanVibrate] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const prefs = readFeelPrefs();
    /* eslint-disable react-hooks/set-state-in-effect -- one-shot hydration from storage */
    setSoundOn(prefs.soundOn);
    setHapticsOn(prefs.hapticsOn);
    setCanVibrate(window.matchMedia("(pointer: coarse)").matches && "vibrate" in navigator);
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

  return (
    <div className="flex items-center gap-1">
      <button type="button" onClick={toggleSound} aria-label={soundOn ? "Mute sound" : "Unmute sound"} title={soundOn ? "Sound on" : "Sound off"} className={HEADER_BUTTON}>
        {soundOn ? <Volume2 className="h-5 w-5" aria-hidden /> : <VolumeX className="h-5 w-5" aria-hidden />}
      </button>
      {canVibrate && (
        <button type="button" onClick={toggleHaptics} aria-label={hapticsOn ? "Turn vibration off" : "Turn vibration on"} title={hapticsOn ? "Vibration on" : "Vibration off"} className={HEADER_BUTTON}>
          {hapticsOn ? <Vibrate className="h-5 w-5" aria-hidden /> : <VibrateOff className="h-5 w-5" aria-hidden />}
        </button>
      )}
    </div>
  );
}

/**
 * Tiny procedural audio engine + vibration helper. No bitmap assets ship; each
 * sound is rendered on demand via WebAudio oscillators / noise + envelopes so
 * the bundle stays small and the tone palette stays cohesive.
 *
 * Audio context is created lazily on the first user gesture (browsers block
 * silent autoplay) and reused for the rest of the session.
 */

export type FeelKind =
  | "dice"
  | "capture"
  | "continent"
  | "emote"
  | "victory"
  | "tick"
  | "place"
  | "march"
  | "hit"
  | "turn"
  | "out";

type FeelPrefs = {
  soundOn: boolean;
  hapticsOn: boolean;
};

const STORAGE_KEY = "conqr.feel-pref.v1";

let audioCtx: AudioContext | null = null;

function ensureCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (audioCtx) return audioCtx;
  const Ctor: typeof AudioContext | undefined =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    audioCtx = new Ctor();
  } catch {
    audioCtx = null;
  }
  return audioCtx;
}

function envelope(
  ctx: AudioContext,
  gain: GainNode,
  attack: number,
  hold: number,
  release: number,
  peak: number,
  startAt = ctx.currentTime
) {
  const t = startAt;
  gain.gain.cancelScheduledValues(t);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), t + attack);
  gain.gain.setValueAtTime(Math.max(0.0001, peak), t + attack + hold);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + hold + release);
}

function playTone(
  ctx: AudioContext,
  frequency: number,
  duration: number,
  type: OscillatorType,
  peak: number,
  detune = 0
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = frequency;
  if (detune !== 0) osc.detune.value = detune;
  osc.connect(gain);
  gain.connect(ctx.destination);
  envelope(ctx, gain, 0.005, 0.02, duration, peak);
  osc.start();
  osc.stop(ctx.currentTime + duration + 0.05);
}

function playNoiseBurst(ctx: AudioContext, duration: number, peak: number) {
  const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(duration * ctx.sampleRate)), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const gain = ctx.createGain();
  src.connect(gain);
  gain.connect(ctx.destination);
  envelope(ctx, gain, 0.002, 0.005, duration, peak);
  src.start();
  src.stop(ctx.currentTime + duration + 0.05);
}

function isMobileUA(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function readFeelPrefs(): FeelPrefs {
  if (typeof window === "undefined") return { soundOn: !isMobileUA(), hapticsOn: true };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { soundOn: !isMobileUA(), hapticsOn: true };
    const parsed = JSON.parse(raw) as Partial<FeelPrefs>;
    return {
      soundOn: parsed.soundOn ?? !isMobileUA(),
      hapticsOn: parsed.hapticsOn ?? true,
    };
  } catch {
    return { soundOn: !isMobileUA(), hapticsOn: true };
  }
}

export function writeFeelPrefs(prefs: FeelPrefs) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore quota / private mode */
  }
}

/** Hint the haptics layer once on first selection so iOS unlocks the audio context. */
export function primeAudio() {
  const ctx = ensureCtx();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume();
  }
}

export function playFeelSound(kind: FeelKind) {
  const ctx = ensureCtx();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume();
  }
  switch (kind) {
    case "dice":
      // A handful of wooden dice clattering to a stop
      [0, 90, 210, 380, 560, 640].forEach((ms, i) => {
        window.setTimeout(() => playNoiseBurst(ctx, 0.035, 0.2 - i * 0.02), ms);
      });
      break;
    case "capture":
      // Stamp thud + low triad
      playNoiseBurst(ctx, 0.08, 0.22);
      playTone(ctx, 220, 0.35, "sine", 0.16);
      window.setTimeout(() => playTone(ctx, 330, 0.3, "triangle", 0.12), 60);
      break;
    case "continent":
      // Short triumphant trumpet ish: rising perfect fifth
      playTone(ctx, 440, 0.18, "sawtooth", 0.08);
      window.setTimeout(() => playTone(ctx, 660, 0.32, "sawtooth", 0.09), 120);
      break;
    case "emote":
      playTone(ctx, 880, 0.12, "triangle", 0.07);
      window.setTimeout(() => playTone(ctx, 660, 0.1, "triangle", 0.06), 60);
      break;
    case "victory":
      // C major rolled
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        window.setTimeout(() => playTone(ctx, freq, 0.55, "sawtooth", 0.1), i * 90);
      });
      break;
    case "place":
      // One disc set down on wood
      playNoiseBurst(ctx, 0.03, 0.16);
      playTone(ctx, 420, 0.06, "sine", 0.09);
      break;
    case "march":
      // Discs shuffled along the board
      [0, 110, 220].forEach((ms) => window.setTimeout(() => playNoiseBurst(ctx, 0.03, 0.08), ms));
      break;
    case "hit":
      playNoiseBurst(ctx, 0.07, 0.2);
      playTone(ctx, 150, 0.16, "sine", 0.14);
      break;
    case "turn":
      playTone(ctx, 587.33, 0.14, "triangle", 0.09);
      window.setTimeout(() => playTone(ctx, 880, 0.24, "triangle", 0.09), 110);
      break;
    case "out":
      // A piece tipping over
      playTone(ctx, 300, 0.18, "triangle", 0.1);
      window.setTimeout(() => playTone(ctx, 200, 0.22, "triangle", 0.1), 130);
      window.setTimeout(() => playNoiseBurst(ctx, 0.09, 0.2), 300);
      break;
    case "tick":
      playTone(ctx, 1200, 0.04, "triangle", 0.05);
      break;
  }
}

export function pulseHaptic(durationMs = 20) {
  if (typeof navigator === "undefined") return;
  const vibrate = (navigator as { vibrate?: (pattern: number | number[]) => boolean }).vibrate;
  if (typeof vibrate !== "function") return;
  try {
    vibrate.call(navigator, durationMs);
  } catch {
    /* ignore browsers that reject vibrate */
  }
}

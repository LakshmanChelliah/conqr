/**
 * Persists whether the in-game tutorial has been dismissed at least once.
 * Stored as a simple flag — the tutorial re-opens manually from the HUD’s
 * "?" affordance when the player wants a refresher.
 */
const STORAGE_KEY = "conqr.tutorial.dismissed.v1";

export function readTutorialDismissed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeTutorialDismissed() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, "1");
  } catch {
    /* ignore */
  }
}

/**
 * Browser localStorage for lobby/in-match seat continuity.
 * - Callsign + lobby color survive across rooms.
 * - Resume meta is keyed per-room so refresh during a match reclaims the seat.
 */

const CALLSIGN_STORAGE_KEY = "conqr.callsign";
const LOBBY_COLOR_STORAGE_KEY = "conqr.lobbyColor";

export const MAX_CALLSIGN = 24;

export type ResumeMeta = { token: string; playerIndex: number };

function resumeMetaStorageKey(roomId: string) {
  return `conqr.resumeMeta.${roomId}`;
}

export function readResumeMeta(roomId: string): ResumeMeta | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(resumeMetaStorageKey(roomId));
    if (!raw) return null;
    const data = JSON.parse(raw) as unknown;
    if (!data || typeof data !== "object") return null;
    const token = (data as { token?: unknown }).token;
    const playerIndex = (data as { playerIndex?: unknown }).playerIndex;
    if (typeof token !== "string" || token.length === 0) return null;
    if (typeof playerIndex !== "number" || !Number.isFinite(playerIndex)) return null;
    return { token, playerIndex: Math.floor(playerIndex) };
  } catch {
    return null;
  }
}

export function writeResumeMeta(roomId: string, meta: ResumeMeta) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(resumeMetaStorageKey(roomId), JSON.stringify(meta));
  } catch {
    /* ignore */
  }
}

export function clearResumeMeta(roomId: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(resumeMetaStorageKey(roomId));
  } catch {
    /* ignore */
  }
}

export function readStoredCallsign(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(CALLSIGN_STORAGE_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function writeStoredCallsign(name: string) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CALLSIGN_STORAGE_KEY, name);
  } catch {
    /* ignore */
  }
}

export function readStoredLobbyColor(): number | null {
  if (typeof window === "undefined") return null;
  try {
    const v = window.localStorage.getItem(LOBBY_COLOR_STORAGE_KEY);
    if (v === null) return null;
    const n = parseInt(v, 10);
    if (Number.isFinite(n) && n >= 0 && n <= 5) return n;
  } catch {
    /* ignore */
  }
  return null;
}

export function writeStoredLobbyColor(index: number) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOBBY_COLOR_STORAGE_KEY, String(((index % 6) + 6) % 6));
  } catch {
    /* ignore */
  }
}

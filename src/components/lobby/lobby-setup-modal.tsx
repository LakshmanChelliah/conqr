"use client";

import { useEffect, useRef } from "react";
import { Ban, Loader2, User } from "lucide-react";
import { PLAYER_COLOR_LABELS, PLAYER_UI_SWATCHES } from "@/lib/player-colors";
import { MAX_CALLSIGN } from "@/lib/game-room-session-storage";

type Props = {
  open: boolean;
  isConnectionOpen: boolean;
  /** Falsy until our seat row has appeared in the lobby snapshot. */
  seatPresent: boolean;
  callsignDraft: string;
  onCallsignChange: (next: string) => void;
  colorDraft: number;
  onColorChange: (next: number) => void;
  takenColors: ReadonlySet<number>;
  onSubmit: () => void;
  onClose: () => void;
};

/**
 * First-join "Set up your seat" dialog. Renders only when invoked; the parent
 * still lays out the session/invite panel behind it so newcomers can copy the
 * link before they commit to a callsign.
 */
export function LobbySetupModal({
  open,
  isConnectionOpen,
  seatPresent,
  callsignDraft,
  onCallsignChange,
  colorDraft,
  onColorChange,
  takenColors,
  onSubmit,
  onClose,
}: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    lastFocusRef.current = (typeof document !== "undefined" ? document.activeElement : null) as HTMLElement | null;
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 60);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
      lastFocusRef.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  const draftColor = ((colorDraft % 6) + 6) % 6;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-[color:var(--ink-strong)]/55 backdrop-blur-md sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="lobby-setup-title"
        className="parchment-surface-strong w-full max-w-md rounded-2xl p-6 sm:rounded-2xl sm:p-7"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[color:var(--wax-red)]/45 bg-[color:var(--wax-red)]/12 text-[color:var(--wax-red)]">
            <User className="h-5 w-5" aria-hidden />
          </div>
          <div className="min-w-0 flex-1">
            <p id="lobby-setup-title" className="display-serif text-xl font-semibold tracking-tight text-[color:var(--ink-strong)]">
              Set up your seat
            </p>
            <p className="mt-1 text-sm leading-relaxed text-[color:var(--ink-faint)]">
              Choose a callsign and tactical color, then tap Ready Up. The invite link panel is right behind this dialog
              — skip to grab it and come back from your roster row.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ml-1 rounded-md px-2 py-1 text-xs font-medium text-[color:var(--ink-faint)] transition hover:bg-[color:var(--parchment-inset)]/60 hover:text-[color:var(--ink-strong)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)]"
            aria-label="Dismiss seat setup"
          >
            Skip
          </button>
        </div>

        {!seatPresent ? (
          <div className="parchment-inset-card mt-6 flex items-center justify-center gap-2 rounded-xl py-8 text-sm text-[color:var(--ink-faint)]">
            <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[color:var(--wax-red)]/80" aria-hidden />
            Taking your place at the table…
          </div>
        ) : (
          <div className="mt-7 flex flex-col gap-0">
            <div>
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="lobby-setup-callsign" className="text-sm font-medium text-[color:var(--ink-strong)]">
                  Callsign
                </label>
                <span className="tabular-nums font-mono text-[11px] text-[color:var(--ink-faint)]" aria-live="polite">
                  {callsignDraft.length}/{MAX_CALLSIGN}
                </span>
              </div>
              <input
                id="lobby-setup-callsign"
                ref={inputRef}
                type="text"
                maxLength={MAX_CALLSIGN}
                autoComplete="off"
                value={callsignDraft}
                onChange={(e) => onCallsignChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") onSubmit();
                }}
                placeholder="e.g. Frostline"
                disabled={!isConnectionOpen}
                className="mt-2.5 h-12 w-full rounded-xl border border-[color:var(--paper-stroke)] bg-[color:var(--parchment-bg)] px-3.5 text-[15px] leading-none text-[color:var(--ink-strong)] placeholder:text-[color:var(--ink-mist)] focus:border-[color:var(--wax-red)] focus:outline-none focus:ring-2 focus:ring-[color:var(--wax-red)]/25 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm"
              />
            </div>

            <fieldset className="mt-6 min-w-0 border-0 p-0">
              <legend className="text-sm font-medium text-[color:var(--ink-strong)]">Tactical color</legend>
              <p className="mt-1 text-xs leading-relaxed text-[color:var(--ink-faint)]">
                Six distinct sealing-wax inks. Slots already chosen by someone who tapped Ready Up are locked.
              </p>
              <div
                className="mt-3.5 grid grid-cols-3 gap-2 sm:grid-cols-6 sm:gap-2.5"
                role="group"
                aria-label="Tactical color"
              >
                {PLAYER_UI_SWATCHES.map((swatch, idx) => {
                  const selected = draftColor === idx;
                  const takenByOther = takenColors.has(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={!isConnectionOpen || takenByOther}
                      onClick={() => onColorChange(idx)}
                      aria-pressed={selected}
                      aria-label={`${PLAYER_COLOR_LABELS[idx] ?? `Color ${idx + 1}`}${selected ? ", selected" : ""}${takenByOther ? ", taken by another player" : ""}`}
                      className={`relative flex h-12 items-center justify-center rounded-xl border transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] disabled:cursor-not-allowed ${
                        takenByOther
                          ? "border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/40 opacity-45 saturate-[0.35]"
                          : selected
                            ? "border-[color:var(--wax-red)] bg-[color:var(--parchment-inset)] shadow-[inset_0_0_0_1px_var(--wax-red)]"
                            : "border-[color:var(--paper-stroke)] bg-[color:var(--parchment-inset)]/60 hover:border-[color:var(--ink-faint)] hover:bg-[color:var(--parchment-inset)]"
                      }`}
                    >
                      <span
                        className={`h-8 w-8 rounded-full border border-[color:var(--ink-strong)]/40 shadow-inner ${
                          selected && !takenByOther
                            ? "ring-2 ring-[color:var(--wax-gold)] ring-offset-2 ring-offset-[color:var(--parchment-inset)]"
                            : "ring-1 ring-[color:var(--paper-stroke)]"
                        }`}
                        style={{ backgroundColor: swatch }}
                      />
                      {takenByOther && (
                        <span className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-[color:var(--parchment-inset)]/60">
                          <Ban className="h-4 w-4 text-[color:var(--ink-faint)]" aria-hidden />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <button
              type="button"
              onClick={onSubmit}
              disabled={!isConnectionOpen || takenColors.has(draftColor)}
              className="mt-6 h-12 w-full rounded-xl border-2 border-[color:var(--wax-red)] bg-[color:var(--wax-red)] text-sm font-semibold text-[color:var(--parchment-bg)] shadow-[0_4px_18px_-8px_rgba(155,28,28,0.45)] transition hover:bg-[color:var(--wax-red-bright)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--wax-gold)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Ready Up
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

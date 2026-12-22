"use client";

import { Meeple } from "@/components/meeple";
import { TableDialog } from "@/components/table-dialog";
import { MAX_CALLSIGN } from "@/lib/game-room-session-storage";
import { SEAT_COLORS } from "@/lib/player-colors";

type Props = {
  open: boolean;
  isConnectionOpen: boolean;
  /** False until our seat row has appeared in the lobby snapshot. */
  seatPresent: boolean;
  callsignDraft: string;
  onCallsignChange: (next: string) => void;
  colorDraft: number;
  onColorChange: (next: number) => void;
  takenColors: ReadonlySet<number>;
  onSubmit: () => void;
  onClose: () => void;
};

/** Pick a name and a piece. Closing it is fine: the seat keeps a "Set up" button. */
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
  const n = SEAT_COLORS.length;
  const chosen = ((colorDraft % n) + n) % n;
  const canSubmit = isConnectionOpen && seatPresent && !takenColors.has(chosen);
  return (
    <TableDialog open={open} title="Take a seat" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSubmit) onSubmit();
        }}
      >
        <label htmlFor="seat-name" className="font-extrabold text-ink-strong">
          Your name
        </label>
        <input
          id="seat-name"
          type="text"
          maxLength={MAX_CALLSIGN}
          autoComplete="off"
          enterKeyHint="done"
          value={callsignDraft}
          onChange={(e) => onCallsignChange(e.target.value)}
          disabled={!isConnectionOpen}
          className="field mt-1.5"
        />
        <fieldset className="mt-5">
          <legend className="font-extrabold text-ink-strong">Your piece</legend>
          <div className="mt-2 grid grid-cols-3 gap-2.5 sm:grid-cols-6 sm:gap-1.5">
            {SEAT_COLORS.map((color, i) => {
              const taken = takenColors.has(i);
              const on = chosen === i;
              return (
                <button
                  key={color.label}
                  type="button"
                  disabled={!isConnectionOpen || taken}
                  onClick={() => onColorChange(i)}
                  aria-pressed={on}
                  aria-label={taken ? `${color.label}, taken` : color.label}
                  className={`flex flex-col items-center rounded-2xl pb-1.5 pt-2 text-sm font-bold transition-colors disabled:cursor-not-allowed ${
                    on ? "bg-ink-strong text-card" : "bg-card-muted text-ink"
                  } ${taken ? "opacity-45" : ""}`}
                >
                  <Meeple
                    color={color}
                    className={`h-12 w-12 !transition-transform !duration-200 ${on ? "-translate-y-1 scale-110" : ""}`}
                  />
                  {taken ? "Taken" : color.label}
                </button>
              );
            })}
          </div>
        </fieldset>
        <button type="submit" disabled={!canSubmit} className="btn btn-primary mt-6 w-full text-xl">
          {seatPresent ? "I'm ready" : "Finding you a seat"}
        </button>
      </form>
    </TableDialog>
  );
}

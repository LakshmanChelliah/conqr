"use client";

import { TableDialog } from "@/components/table-dialog";

export function EliminatedOverlay({ open, onSpectate }: { open: boolean; onSpectate: () => void }) {
  return (
    <TableDialog open={open} title="You're out" onClose={onSpectate}>
      <p>Your last region is gone. You can stay and watch how it ends.</p>
      <button type="button" onClick={onSpectate} className="btn btn-primary mt-5 w-full">
        Keep watching
      </button>
    </TableDialog>
  );
}

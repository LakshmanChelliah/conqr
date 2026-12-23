"use client";

import { Check, Copy, Eye } from "lucide-react";
import { shortRoomCode } from "@/lib/room-header-copy";

export type CopiedLink = "invite" | "spectator" | null;

type Props = {
  roomId: string;
  copied: CopiedLink;
  onCopyInvite: () => void;
  /** Read-only share: same URL plus `?spectator=1`. */
  onCopySpectator: () => void;
};

/** How friends get to this table. */
export function SessionBar({ roomId, copied, onCopyInvite, onCopySpectator }: Props) {
  return (
    <section aria-labelledby="lobby-invite" className="parchment-surface rounded-3xl p-5 md:p-6">
      <h2 id="lobby-invite" className="font-display text-2xl text-ink-strong">
        Invite friends
      </h2>
      <p className="mt-1 text-ink-faint">
        Anyone with the link sits down here. This is room{" "}
        <span className="font-extrabold text-ink-strong">{shortRoomCode(roomId)}</span>.
      </p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
        <button type="button" onClick={onCopyInvite} className="btn btn-quiet flex-1">
          {copied === "invite" ? <Check className="h-5 w-5" aria-hidden /> : <Copy className="h-5 w-5" aria-hidden />}
          {copied === "invite" ? "Copied" : "Copy invite link"}
        </button>
        <button type="button" onClick={onCopySpectator} className="btn btn-quiet flex-1">
          {copied === "spectator" ? <Check className="h-5 w-5" aria-hidden /> : <Eye className="h-5 w-5" aria-hidden />}
          {copied === "spectator" ? "Copied" : "Copy watch-only link"}
        </button>
      </div>
      <span role="status" className="sr-only">
        {copied ? "Link copied" : ""}
      </span>
    </section>
  );
}

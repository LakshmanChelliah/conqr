"use client";

import { BotPanel } from "@/components/lobby/bot-panel";
import { HostLaunchPanel } from "@/components/lobby/host-launch-panel";
import { HostSettingsPanel } from "@/components/lobby/host-settings-panel";
import { LobbyRoster, MAX_SEATS } from "@/components/lobby/lobby-roster";
import { SessionBar, type CopiedLink } from "@/components/lobby/session-bar";
import type { BotDifficulty, GameLobbySettings, RoomSnapshot } from "@/types/game-room";

type Props = {
  snapshot: RoomSnapshot;
  roomId: string;
  myConnectionId: string | null;
  isConnectionOpen: boolean;
  copied: CopiedLink;
  isHost: boolean;
  settings: GameLobbySettings;
  panelOpen: boolean;
  onPanelOpenChange: (open: boolean) => void;
  onCopyInvite: () => void;
  onCopySpectator: () => void;
  onEditSeat: () => void;
  onStartGame: () => void;
  onSetSettingsDraft: (updater: (s: GameLobbySettings) => GameLobbySettings) => void;
  sendLobbyGameSettings: (partial: Partial<GameLobbySettings>) => void;
  queueLobbyNumericSettings: (partial: Partial<GameLobbySettings>) => void;
  onAddBot: (difficulty: BotDifficulty) => void;
  onRemoveBot: (playerIndex: number) => void;
};

/** Everyone at the table before the match. Drafts and storage live with the parent. */
export function LobbyView({
  snapshot,
  roomId,
  myConnectionId,
  isConnectionOpen,
  copied,
  isHost,
  settings,
  panelOpen,
  onPanelOpenChange,
  onCopyInvite,
  onCopySpectator,
  onEditSeat,
  onStartGame,
  onSetSettingsDraft,
  sendLobbyGameSettings,
  queueLobbyNumericSettings,
  onAddBot,
  onRemoveBot,
}: Props) {
  const { players } = snapshot;
  const host = players.find((p) => p.connectionId === snapshot.hostConnectionId);
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-8">
      <div className="flex min-w-0 flex-col gap-6">
        <LobbyRoster
          snapshot={snapshot}
          myConnectionId={myConnectionId}
          onEditSeat={onEditSeat}
          isHost={isHost}
          onRemoveBot={onRemoveBot}
        />
        {isHost && (
          <BotPanel seatsLeft={MAX_SEATS - players.length} isConnectionOpen={isConnectionOpen} onAddBot={onAddBot} />
        )}
        <SessionBar roomId={roomId} copied={copied} onCopyInvite={onCopyInvite} onCopySpectator={onCopySpectator} />
      </div>
      {/* On a phone these join the same column, so the start button can stick to the bottom of the page. */}
      <div className="contents lg:flex lg:min-w-0 lg:flex-col-reverse lg:gap-6">
        <HostSettingsPanel
          settings={settings}
          isHost={isHost}
          isConnectionOpen={isConnectionOpen}
          panelOpen={panelOpen}
          onPanelOpenChange={onPanelOpenChange}
          onSetSettingsDraft={onSetSettingsDraft}
          sendLobbyGameSettings={sendLobbyGameSettings}
          queueLobbyNumericSettings={queueLobbyNumericSettings}
        />
        <HostLaunchPanel
          players={players}
          hostName={host?.displayName || null}
          isHost={isHost}
          isConnectionOpen={isConnectionOpen}
          onStartGame={onStartGame}
        />
      </div>
    </div>
  );
}

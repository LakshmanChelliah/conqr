"use client";

import type { BotDifficulty, GameLobbySettings, RoomSnapshot } from "@/types/game-room";
import { BotPanel } from "./bot-panel";
import { HostLaunchPanel } from "./host-launch-panel";
import { HostSettingsPanel } from "./host-settings-panel";
import { LobbyRoster } from "./lobby-roster";
import { SessionBar } from "./session-bar";

type Props = {
  snapshot: RoomSnapshot;
  roomId: string;
  myConnectionId: string | null;
  status: "connecting" | "open" | "closed" | "error";
  error: string | null;
  copyDone: boolean;
  isHost: boolean;
  settings: GameLobbySettings;
  panelOpen: boolean;
  onPanelOpenChange: (open: boolean) => void;
  onCopyInvite: () => void;
  /** Copies a `?spectator=1`-tagged URL for read-only sharing. */
  onCopySpectator?: () => void;
  /** True when the current viewer joined via the spectator link. */
  isSpectator?: boolean;
  onEditSeat: () => void;
  onStartGame: () => void;
  onSetSettingsDraft: (
    updater: GameLobbySettings | ((s: GameLobbySettings) => GameLobbySettings)
  ) => void;
  sendLobbyGameSettings: (partial: Partial<GameLobbySettings>) => void;
  queueLobbyNumericSettings: (partial: Partial<GameLobbySettings>) => void;
  /** Host-only: add a bot at the requested difficulty. */
  onAddBot?: (difficulty: BotDifficulty) => void;
  /** Host-only: remove the bot at the supplied seat index. */
  onRemoveBot?: (playerIndex: number) => void;
};

/**
 * Pure layout/composition for the lobby dashboard once the local seat is
 * profiled. Drafting and storage live with the parent so the first-join modal
 * can share the same state.
 */
export function LobbyView({
  snapshot,
  roomId,
  myConnectionId,
  status,
  error,
  copyDone,
  isHost,
  settings,
  panelOpen,
  onPanelOpenChange,
  onCopyInvite,
  onCopySpectator,
  isSpectator,
  onEditSeat,
  onStartGame,
  onSetSettingsDraft,
  sendLobbyGameSettings,
  queueLobbyNumericSettings,
  onAddBot,
  onRemoveBot,
}: Props) {
  const playerCount = snapshot.players.length;
  const showLaunch = isHost && playerCount >= 2;
  return (
    <div className="flex w-full flex-col gap-6 lg:mx-0 lg:grid lg:max-w-none lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.9fr)] lg:gap-8">
      <SessionBar
        roomId={roomId}
        status={status}
        error={error}
        playerCount={playerCount}
        copyDone={copyDone}
        onCopyInvite={onCopyInvite}
        onCopySpectator={onCopySpectator}
        isSpectator={isSpectator}
      />
      <LobbyRoster
        snapshot={snapshot}
        myConnectionId={myConnectionId}
        status={status}
        onEditSeat={onEditSeat}
        isHost={isHost}
        onRemoveBot={onRemoveBot}
      />
      <HostSettingsPanel
        settings={settings}
        isHost={isHost}
        isConnectionOpen={status === "open"}
        panelOpen={panelOpen}
        onPanelOpenChange={onPanelOpenChange}
        onSetSettingsDraft={onSetSettingsDraft}
        sendLobbyGameSettings={sendLobbyGameSettings}
        queueLobbyNumericSettings={queueLobbyNumericSettings}
      />
      {isHost && (
        <BotPanel
          playerCount={playerCount}
          isConnectionOpen={status === "open"}
          onAddBot={(d) => onAddBot?.(d)}
        />
      )}
      {showLaunch && (
        <HostLaunchPanel
          players={snapshot.players}
          isConnectionOpen={status === "open"}
          onStartGame={onStartGame}
        />
      )}
    </div>
  );
}

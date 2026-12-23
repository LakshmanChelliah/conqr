/**
 * Shareable game room route. Room id comes from the URL segment so friends
 * can join the same PartyKit room by copying the link. Renders the client
 * shell that opens the realtime connection.
 */
import { GameRoomClient } from "@/components/game-room-client";

type Props = {
  params: Promise<{ roomId: string }>;
};

export default async function GameRoomPage({ params }: Props) {
  const { roomId } = await params;

  return <GameRoomClient roomId={roomId} />;
}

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

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_120%_80%_at_50%_-20%,rgba(34,211,238,0.08),transparent_50%),radial-gradient(ellipse_80%_50%_at_100%_50%,rgba(139,92,246,0.05),transparent_45%),linear-gradient(to_bottom,#020617,#0f172a_40%,#020617)]">
      <div className="mx-auto flex w-full max-w-[min(100%,80rem)] flex-col px-4 py-8 md:px-6 md:py-12 lg:px-8">
        <GameRoomClient roomId={roomId} />
      </div>
    </div>
  );
}

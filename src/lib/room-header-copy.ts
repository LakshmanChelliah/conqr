export function shortRoomCode(roomId: string): string {
  const cleaned = roomId.replace(/-/g, "");
  return cleaned.slice(0, 8).toUpperCase();
}

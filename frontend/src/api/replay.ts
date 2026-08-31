// Replay API - fetch a finished game's moves/FEN history for playback (GET /replay/:gameId).

export interface ReplayData {
  fen: string[];
  moves: string[];
  whiteUsername: string;
  blackUsername: string;
  result: string;
}

export async function getReplay(
  gameId: number,
  token: string,
): Promise<ReplayData> {
  const res = await fetch(`/replay/${gameId}`, {
    headers: { Authorization: "Bearer " + token },
  });

  if (!res.ok) {
    if (res.status === 401)
      throw new Error("Session expired, please log in again");
    const body = await res.json().catch(() => null);
    const msg = body?.message;
    throw new Error(
      Array.isArray(msg) ? msg.join(", ") : msg || `Error ${res.status}`,
    );
  }

  const data = (await res.json()) as { game: ReplayData | null };
  if (!data.game) throw new Error("Game not found");
  return data.game;
}

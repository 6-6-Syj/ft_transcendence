// Friends API - friend list, requests (send/accept/reject/remove) and user search.

async function extractError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string | string[] };
    if (Array.isArray(body.message)) return body.message.join(", ");
    if (body.message) return body.message;
  } catch {}
  return `Error ${res.status}`;
}

export type UserStatus = "ONLINE" | "OFFLINE";

export interface Friend {
  id: number;
  username: string;
  avatarUrl: string;
  status: UserStatus;
}

export interface PendingFriendRequest {
  requesterId: number;
  username: string;
  avatarUrl?: string;
  status?: UserStatus;
}

export interface SearchedUser {
  id: number;
  username: string;
  avatarUrl?: string | null;
  status?: UserStatus;
}

type FriendDto = {
  id: number;
  username: string;
  avatarUrl: string | null;
  status: UserStatus;
};

type PendingFriendRequestDto = {
  id: number;
  requester: {
    id: number;
    username: string;
    avatarUrl: string | null;
    status: UserStatus;
  };
};

type FriendRequestDto = {
  receiverId: number;
};

function mapFriendDto(dto: FriendDto): Friend {
  return {
    id: dto.id,
    username: dto.username,
    avatarUrl: dto.avatarUrl ?? "",
    status: dto.status,
  };
}

function mapPendingFriendRequestDto(
  dto: PendingFriendRequestDto,
): PendingFriendRequest {
  return {
    requesterId: dto.requester.id,
    username: dto.requester.username,
    avatarUrl: dto.requester.avatarUrl ?? undefined,
    status: dto.requester.status,
  };
}

function getAuthHeaders(token: string): HeadersInit {
  return {
    Authorization: "Bearer " + token,
    "Cache-Control": "no-cache, no-store, must-revalidate",
    Pragma: "no-cache",
    Expires: "0",
  };
}

export async function getFriends(token: string): Promise<Friend[]> {
  const res = await fetch("/friends/list", {
    headers: getAuthHeaders(token),
  });

  if (!res.ok) throw new Error(await extractError(res));

  const data = (await res.json()) as FriendDto[];
  if (!Array.isArray(data)) return [];

  return data.map(mapFriendDto);
}

export async function getPendingFriendRequests(
  token: string,
): Promise<PendingFriendRequest[]> {
  const res = await fetch("/friends/pending", {
    headers: getAuthHeaders(token),
  });

  if (!res.ok) throw new Error(await extractError(res));

  const data = (await res.json()) as PendingFriendRequestDto[];
  if (!Array.isArray(data)) return [];

  return data.map(mapPendingFriendRequestDto);
}

export async function searchUsersByUsername(
  token: string,
  username: string,
): Promise<SearchedUser[]> {
  if (!username.trim()) return [];

  const res = await fetch(
    `/users/search?username=${encodeURIComponent(username)}`,
    {
      headers: getAuthHeaders(token),
    },
  );

  if (!res.ok) throw new Error(await extractError(res));

  const data = (await res.json()) as SearchedUser[];
  if (!Array.isArray(data)) return [];

  return data;
}

export async function sendFriendRequest(
  token: string,
  receiverId: number,
): Promise<void> {
  const payload: FriendRequestDto = { receiverId };

  const res = await fetch("/friends/request", {
    method: "POST",
    headers: {
      ...getAuthHeaders(token),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) throw new Error(await extractError(res));
}

export async function acceptFriendRequest(
  token: string,
  requesterId: number,
): Promise<void> {
  const res = await fetch(`/friends/accept/${requesterId}`, {
    method: "PATCH",
    headers: getAuthHeaders(token),
  });

  if (!res.ok) throw new Error(await extractError(res));
}

export async function rejectFriendRequest(
  token: string,
  requesterId: number,
): Promise<void> {
  const res = await fetch(`/friends/reject/${requesterId}`, {
    method: "DELETE",
    headers: getAuthHeaders(token),
  });

  if (!res.ok) throw new Error(await extractError(res));
}

export async function removeFriend(
  token: string,
  friendId: number,
): Promise<void> {
  const res = await fetch(`/friends/${friendId}`, {
    method: "DELETE",
    headers: getAuthHeaders(token),
  });

  if (!res.ok) throw new Error(await extractError(res));
}

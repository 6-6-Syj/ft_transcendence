// Chat API - REST history for a conversation with a friend (GET /chat/conversation/:friendId).

import type {
  ChatMessage,
  ConversationPage,
} from "../components/social/social.types";

async function extractError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string | string[] };
    if (Array.isArray(body.message)) return body.message.join(", ");
    if (body.message) return body.message;
  } catch {}
  return `Error ${res.status}`;
}

function getAuthHeaders(token: string): HeadersInit {
  return {
    Authorization: "Bearer " + token,
    "Content-Type": "application/json",
  };
}

// chat history with REST
export async function getConversation(
  token: string,
  friendId: number,
  limit: number = 50,
  offset: number = 0,
): Promise<ConversationPage> {
  const res = await fetch(
    `/chat/conversation/${friendId}?limit=${limit}&offset=${offset}`,
    { headers: getAuthHeaders(token) },
  );

  if (!res.ok) throw new Error(await extractError(res));
  return (await res.json()) as ConversationPage;
}

// Send a message via REST
export async function sendMessage(
  token: string,
  friendId: number,
  content: string,
): Promise<ChatMessage> {
  const res = await fetch("/chat/send", {
    method: "POST",
    headers: getAuthHeaders(token),
    body: JSON.stringify({ recipientId: friendId, content }),
  });

  if (!res.ok) throw new Error(await extractError(res));
  return (await res.json()) as ChatMessage;
}

export async function blockUser(
  token: string,
  blockedId: number,
): Promise<void> {
  const res = await fetch(`/chat/block/${blockedId}`, {
    method: "POST",
    headers: getAuthHeaders(token),
  });

  if (!res.ok) throw new Error(await extractError(res));
}

export async function unblockUser(
  token: string,
  blockedId: number,
): Promise<void> {
  const res = await fetch(`/chat/block/${blockedId}`, {
    method: "DELETE",
    headers: getAuthHeaders(token),
  });

  if (!res.ok) throw new Error(await extractError(res));
}

// check user block ( from me or him )
export async function getBlockStatus(
  token: string,
  userId: number,
): Promise<{
  isBlocked: boolean;
  blockedByMe: number | false;
  blockedByThem: number | false;
}> {
  const res = await fetch(`/chat/block/status/${userId}`, {
    headers: getAuthHeaders(token),
  });

  if (!res.ok) throw new Error(await extractError(res));
  return (await res.json()) as {
    isBlocked: boolean;
    blockedByMe: number | false;
    blockedByThem: number | false;
  };
}

export async function markAsRead(
  token: string,
  senderId: number,
): Promise<{ markedAsRead: number }> {
  const res = await fetch(`/chat/read/${senderId}`, {
    method: "PATCH",
    headers: getAuthHeaders(token),
  });

  if (!res.ok) throw new Error(await extractError(res));
  return (await res.json()) as { markedAsRead: number };
}

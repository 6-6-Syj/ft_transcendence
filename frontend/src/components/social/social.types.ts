export type GameInvitation = {
  gameId: number;
  fromUserId: number;
  fromUsername: string;
  initialTimeSecs: number;
  incrementMs: number;
};

export type SocialTab = "friends" | "chats";

// raw format sent by the back end
export type ChatMessage = {
  id: number;
  content: string;
  createdAt: string;
  readAt: string | null;
  senderId: number;
  recipientId: number;
  sender: {
    id: number;
    username: string;
    avatarUrl: string | null;
  };
};

export type ConversationPage = {
  messages: ChatMessage[];
  total: number;
  limit: number;
  offset: number;
};

export type MessageStatus = "sending" | "sent" | "failed" | "read";

export type UIChatMessage = ChatMessage & { 
  status: MessageStatus;
};

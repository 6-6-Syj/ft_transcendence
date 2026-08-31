import { useEffect, useRef } from "react";
import type { UIChatMessage } from "../social.types";

type ChatMessageListProps = {
  messages: UIChatMessage[];
  loading: boolean;
  userId?: number;
  myAvatarUrl?: string | null;
  friendAvatarUrl?: string | null;
  myUsername?: string | null;
  friendUsername?: string | null;
};

export function ChatMessageList({
  messages,
  loading,
  userId,
  myAvatarUrl,
  friendAvatarUrl,
  myUsername,
  friendUsername,
}: ChatMessageListProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (containerRef.current) {
        containerRef.current.scrollTop = containerRef.current.scrollHeight;
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [messages]);

  return (
    <div
      ref={containerRef}
      className="flex-1 rounded-lg p-4 mt-4 overflow-y-auto
        [scrollbar-width:thin] [scrollbar-color:#c9a84c_transparent]
        [&::-webkit-scrollbar]:w-1.5
        [&::-webkit-scrollbar-track]:bg-transparent
        [&::-webkit-scrollbar-thumb]:bg-tavern-gold/40
        [&::-webkit-scrollbar-thumb]:rounded-full
        hover:[&::-webkit-scrollbar-thumb]:bg-tavern-gold/70"
    >
      {loading ? (
        <p className="text-tavern-gold-light">Loading messages...</p>
      ) : messages.length === 0 ? (
        <p className="text-tavern-gold-light">No messages yet.</p>
      ) : (
        <div className="flex flex-col gap-4 w-full">
          {messages.map((message) => {
            const isMyMessage = message.senderId === userId;

            const avatarUrl = isMyMessage ? myAvatarUrl : friendAvatarUrl;
            const imgSrc = `/users/${message.senderId}/avatar?v=${avatarUrl ?? "default"}`;
            const senderUsername =
              (isMyMessage ? myUsername : friendUsername) ??
              message.sender.username;

            const sendTime = new Date(message.createdAt).toLocaleTimeString(
              [],
              { hour: "2-digit", minute: "2-digit" },
            );
            const readTime = message.readAt
              ? new Date(message.readAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : null;

            return (
              <div
                key={message.id}
                className={`flex w-full ${isMyMessage ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`flex max-w-[85%] gap-2 ${isMyMessage ? "flex-row-reverse" : "flex-row"}`}
                >
                  <div className="flex-shrink-0 mt-auto">
                    {message.sender.avatarUrl ? (
                      <img
                        src={imgSrc}
                        alt={senderUsername}
                        className="h-8 w-8 rounded-full object-cover border border-tavern-divider/40"
                      />
                    ) : (
                      <div className="h-8 w-8 rounded-full bg-tavern-ink flex items-center justify-center text-xs text-tavern-cream font-bold">
                        {senderUsername}
                      </div>
                    )}
                  </div>

                  <div
                    className={`flex flex-col min-w-0 ${isMyMessage ? "items-end" : "items-start"}`}
                  >
                    <span className="text-xs text-tavern-gold-light mb-1 ml-1 mr-1">
                      {senderUsername}
                    </span>

                    <div
                      className={`rounded-2xl px-4 py-2 text-sm shadow-sm max-w-full ${
                        isMyMessage
                          ? "bg-tavern-gold text-tavern-black rounded-br-none"
                          : "bg-tavern-ink/60 text-tavern-cream rounded-bl-none"
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words overflow-hidden">
                        {message.content}
                      </p>
                    </div>

                    <div className="mt-1 flex items-center gap-1 text-[10px] text-tavern-gold-light">
                      <span>{sendTime}</span>
                      {isMyMessage && (
                        <span className="ml-1">
                          {message.status === "sending" && "🕒"}
                          {message.status === "sent" && "✓"}
                          {message.status === "read" && (
                            <span className="text-tavern-gold flex items-center gap-1">
                              ✓✓
                              {readTime && (
                                <span className="text-tavern-gold-light/70 text-[9px] font-medium">
                                  (read at {readTime})
                                </span>
                              )}
                            </span>
                          )}
                          {message.status === "failed" && (
                            <span className="text-tavern-danger-light">❌</span>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef} />
        </div>
      )}
    </div>
  );
}

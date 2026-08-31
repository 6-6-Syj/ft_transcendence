import { useState, useEffect } from "react";
import {
  getConversation,
  sendMessage,
  blockUser,
  unblockUser,
  getBlockStatus,
  markAsRead,
} from "../api/chat";
import type {
  ChatMessage,
  SocialTab,
  UIChatMessage,
} from "../components/social/social.types";
import { showToast } from "../lib/toast";

export const TIME_PRESETS = [
  { label: "Blitz 3+2", initialTimeSecs: 180, incrementMs: 2000 },
  { label: "Rapide 5+0", initialTimeSecs: 300, incrementMs: 0 },
  { label: "Classique 10+0", initialTimeSecs: 600, incrementMs: 0 },
];

export function useChat(
  selectedFriendId: number | null,
  accessToken: string | null,
  socket: any,
  invitingFriendId: number | null = null,
  onInviteGame?: (
    friendId: number,
    initialTimeSecs: number,
    incrementMs: number,
  ) => void,
  onCancelInvite?: () => void,
  isSocialOpen: boolean = false,
  activeTab: SocialTab = "friends",
) {
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState<UIChatMessage[]>([]);

  const [isBlockedByMe, setIsBlockedByMe] = useState(false);
  const [amIBlocked, setAmIBlocked] = useState(false);

  const [isFriendTyping, setIsFriendTyping] = useState(false);

  // Time control picker: preset index, or -1 for a custom value
  const [presetIndex, setPresetIndex] = useState(0);
  const [customMinutes, setCustomMinutes] = useState(5);
  const [customIncrement, setCustomIncrement] = useState(0);

  const toUIChatMessage = (dto: ChatMessage): UIChatMessage => ({
    ...dto,
    status: dto.readAt ? "read" : "sent",
  });

  useEffect(() => {
    if (!selectedFriendId || !accessToken) {
      setMessages([]);
      return;
    }

    let cancelled = false;

    async function loadConversation() {
      setLoading(true);
      try {
        const data = await getConversation(
          accessToken as string,
          selectedFriendId as number,
        );
        const blockStatus = await getBlockStatus(
          accessToken as string,
          selectedFriendId as number,
        );

        if (cancelled) return;

        setIsBlockedByMe(!!blockStatus.blockedByMe);
        setAmIBlocked(!!blockStatus.blockedByThem);

        const conversationMapped = data.messages
          .map((m: any) => toUIChatMessage(m))
          .sort(
            (a: any, b: any) =>
              Date.parse(a.createdAt) - Date.parse(b.createdAt),
          );

        setMessages(conversationMapped);

        // in its own try/catch block to display the discussion even if markAsRead returns an error
        if (isSocialOpen && activeTab === "chats") {
          try {
            await markAsRead(accessToken as string, selectedFriendId as number);
          } catch (readError) {}
        }
      } catch (e) {
        if (!cancelled)
          showToast(
            e instanceof Error ? e.message : "Error loading chat",
            "error",
          );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadConversation();

    return () => {
      cancelled = true;
    };
  }, [selectedFriendId, accessToken, isSocialOpen, activeTab]);

  // reset isTyping when change conversation
  useEffect(() => {
    setIsFriendTyping(false);
  }, [selectedFriendId]);

  useEffect(() => {
    if (
      isSocialOpen &&
      activeTab === "chats" &&
      selectedFriendId &&
      accessToken
    ) {
      markAsRead(accessToken, selectedFriendId).catch((e) =>
        console.warn("Error auto-read", e),
      );
    }
  }, [isSocialOpen, activeTab, selectedFriendId, accessToken]);

  // useEffect for on ws (to send socket)
  useEffect(() => {
    if (!socket || !selectedFriendId || !accessToken) return;

    // when we receive message
    const msg = async (dto: ChatMessage) => {
      if (
        dto.senderId !== selectedFriendId &&
        dto.recipientId !== selectedFriendId
      )
        return;
      setMessages((prev) => [...prev, toUIChatMessage(dto)]);

      if (
        dto.senderId === selectedFriendId &&
        isSocialOpen &&
        activeTab === "chats"
      ) {
        try {
          await markAsRead(accessToken, selectedFriendId);
        } catch (e) {
          console.warn("Error auto-read", e);
        }
      }
    };

    const onBlocked = (dto: { blockedBy: number }) => {
      if (dto.blockedBy === selectedFriendId) setAmIBlocked(true);
    };

    const onUnblocked = (dto: { unblockedBy: number }) => {
      if (dto.unblockedBy === selectedFriendId) setAmIBlocked(false);
    };

    const onUserTyping = (dto: { userId: number }) => {
      if (dto.userId === selectedFriendId) setIsFriendTyping(true);
    };

    const onUserStopTyping = (dto: { userId: number }) => {
      if (dto.userId === selectedFriendId) setIsFriendTyping(false);
    };

    const onMessageRead = (dto: { readerId: number; readAt: string }) => {
      if (dto.readerId === selectedFriendId)
        setMessages((prev) =>
          prev.map((m) =>
            m.senderId !== selectedFriendId && !m.readAt
              ? { ...m, readAt: dto.readAt, status: "read" }
              : m,
          ),
        );
    };

    socket.on("new_message", msg);
    socket.on("user_blocked", onBlocked);
    socket.on("user_unblocked", onUnblocked);
    socket.on("user_typing", onUserTyping);
    socket.on("user_stop_typing", onUserStopTyping);
    socket.on("messages_read", onMessageRead);

    return () => {
      socket.off("new_message", msg);
      socket.off("user_blocked", onBlocked);
      socket.off("user_unblocked", onUnblocked);
      socket.off("user_typing", onUserTyping);
      socket.off("user_stop_typing", onUserStopTyping);
      socket.off("messages_read", onMessageRead);
    };
  }, [socket, selectedFriendId, accessToken, isSocialOpen, activeTab]);

  const onSendMessage = async (content: string) => {
    if (!selectedFriendId || !accessToken) return;
    const dto = await sendMessage(accessToken, selectedFriendId, content);
    setMessages((prev) => [...prev, toUIChatMessage(dto)]);
  };

  const onBlockClick = async () => {
    if (!selectedFriendId || !accessToken) return;
    await blockUser(accessToken, selectedFriendId);
    setIsBlockedByMe(true);
  };

  const onUnblockClick = async () => {
    if (!selectedFriendId || !accessToken) return;
    await unblockUser(accessToken, selectedFriendId);
    setIsBlockedByMe(false);
  };

  // Game proposal: Selected tempo (preset or custom)
  const timeControl =
    presetIndex >= 0
      ? {
          initialTimeSecs: TIME_PRESETS[presetIndex].initialTimeSecs,
          incrementMs: TIME_PRESETS[presetIndex].incrementMs,
        }
      : {
          initialTimeSecs: customMinutes * 60,
          incrementMs: customIncrement * 1000,
        };

  const isTimeControlValid =
    Number.isInteger(timeControl.initialTimeSecs) &&
    timeControl.initialTimeSecs >= 60 &&
    timeControl.initialTimeSecs <= 3600 &&
    Number.isInteger(timeControl.incrementMs) &&
    timeControl.incrementMs >= 0 &&
    timeControl.incrementMs <= 60000;

  const isInvitingSelectedFriend =
    invitingFriendId !== null && invitingFriendId === selectedFriendId;

  const handleGameButtonClick = () => {
    if (!selectedFriendId) return;

    if (isInvitingSelectedFriend) {
      onCancelInvite?.();
    } else {
      onInviteGame?.(
        selectedFriendId,
        timeControl.initialTimeSecs,
        timeControl.incrementMs,
      );
    }
  };

  return {
    loading,
    messages,
    isBlockedByMe,
    amIBlocked,
    isFriendTyping,
    onSendMessage,
    onBlockClick,
    onUnblockClick,
    presetIndex,
    setPresetIndex,
    customMinutes,
    setCustomMinutes,
    customIncrement,
    setCustomIncrement,
    isTimeControlValid,
    isInvitingSelectedFriend,
    handleGameButtonClick,
  };
}

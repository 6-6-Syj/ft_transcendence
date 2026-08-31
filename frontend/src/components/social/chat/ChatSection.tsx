import { useAuth } from "../../../context/AuthContext";
import { useSocket } from "../../../context/SocketContext";
import { useChat } from "../../../hooks/useChat";
import { showToast } from "../../../lib/toast";

import { ChatHeader } from "./ChatHeader";
import { ChatMessageList } from "./ChatMessageList";
import { ChatGameInvite } from "./ChatGameInvite";
import { ChatGameProposal } from "./ChatGameProposal";
import { ChatInput } from "./ChatInput";

import type { GameInvitation, SocialTab } from "../social.types";

type ChatSectionProps = {
  selectedFriend?: { id: number; username: string; avatarUrl: string | null; status: "ONLINE" | "OFFLINE" } | null;
  incomingGameInvite?: GameInvitation | null;
  onInviteGame?: (friendId: number, initialTimeSecs: number, incrementMs: number) => void;
  onAcceptGameInvite?: () => void;
  onDeclineGameInvite?: () => void;
  gameActionPending?: boolean;

  invitingFriendId?: number | null;
  onCancelInvite?: () => void;
  isSocialOpen?: boolean;
  activeTab?: SocialTab;
};

export function ChatSection({
  selectedFriend,
  incomingGameInvite = null,
  onInviteGame,
  onAcceptGameInvite,
  onDeclineGameInvite,
  gameActionPending = false,

  invitingFriendId = null,
  onCancelInvite,
  isSocialOpen = false,
  activeTab = "friends",
}: ChatSectionProps): JSX.Element {

  const { accessToken, user } = useAuth();
  const { socket } = useSocket();

  const selectedFriendId = selectedFriend?.id ?? null;

  const {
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
  } = useChat(
    selectedFriendId,
    accessToken,
    socket,
    invitingFriendId,
    onInviteGame,
    onCancelInvite,
    isSocialOpen,
    activeTab
  );

  const handleBlockClick = async () => {
    try {
      await onBlockClick();
      showToast("User blocked.", "success");
    }
    catch (e) {
      showToast(e instanceof Error ? e.message : "Error block", "error");
    }
  };

  const handleUnblockClick = async () => {
    try {
      await onUnblockClick();
      showToast("User unblocked.", "success");
    }
    catch (e) {
      showToast(e instanceof Error ? e.message : "Error unblock", "error");
    }
  };

  const invitationForCurrentConversation =
    incomingGameInvite?.fromUserId === selectedFriendId ? incomingGameInvite : null;

  return (
    <section className="flex h-full w-full max-w-md mx-auto flex-col rounded-xl border border-tavern-divider/40 bg-tavern-ink/30 p-6 overflow-hidden">

      <ChatHeader
        friendProfile={selectedFriend}
        selectedFriendId={selectedFriendId}
        isBlockedByMe={isBlockedByMe}
        onBlock={handleBlockClick}
        onUnblock={handleUnblockClick}
      />

      {!selectedFriendId && (
        <p className="text-tavern-gold-light">Open a chat from the Friends tab (Chat button).</p>
      )}

      {selectedFriendId && (
        <>
          <ChatGameProposal
            presetIndex={presetIndex}
            setPresetIndex={setPresetIndex}
            customMinutes={customMinutes}
            setCustomMinutes={setCustomMinutes}
            customIncrement={customIncrement}
            setCustomIncrement={setCustomIncrement}
            isInvitingSelectedFriend={isInvitingSelectedFriend}
            gameActionPending={gameActionPending}
            isTimeControlValid={isTimeControlValid}
            hasPendingIncomingInvite={!!invitationForCurrentConversation}
            isBlocked={isBlockedByMe || amIBlocked}
            onGameButtonClick={handleGameButtonClick}
          />

          <ChatMessageList
            messages={messages}
            loading={loading}
            userId={user?.id}
            myAvatarUrl={user?.avatarUrl}
            friendAvatarUrl={selectedFriend?.avatarUrl}
            myUsername={user?.username}
            friendUsername={selectedFriend?.username}
          />

          <ChatGameInvite
            invitation={invitationForCurrentConversation}
            gameActionPending={gameActionPending}
            onAccept={onAcceptGameInvite!}
            onDecline={onDeclineGameInvite!}
          />

          <ChatInput
            selectedFriendId={selectedFriendId}
            socket={socket}
            isBlockedByMe={isBlockedByMe}
            amIBlocked={amIBlocked}
            isFriendTyping={isFriendTyping}
            onSendMessage={onSendMessage}
            onError={(msg) => showToast(msg, "error")}
          />

        </>
      )}
    </section>
  );
}
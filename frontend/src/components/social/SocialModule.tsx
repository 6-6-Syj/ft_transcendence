import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSocket } from "../../context/SocketContext";
import { ChatSection } from "./chat/ChatSection";
import { FriendSection } from "./friends/FriendSection";

import type { GameInvitation, SocialTab } from "./social.types";
import { showToast } from "../../lib/toast";

export function SocialModule(): JSX.Element {
  const { socket } = useSocket();
  const navigate = useNavigate();

  const [incomingGameInvite, setIncomingGameInvite] = useState<GameInvitation | null>(null);
  const [invitingFriendId, setInvitingFriendId] = useState<number | null>(null);
  const [gameActionPending, setGameActionPending] = useState(false);
  const [pendingGameId, setPendingGameId] = useState<number | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<SocialTab>("friends");

  const [selectedFriend, setSelectedFriend] = useState<{ 
    id: number; 
    username: string; 
    avatarUrl: string | null; 
    status: "ONLINE" | "OFFLINE";
  } | null>(null);

  const handleOpenChat = (friend: { id: number; username: string; avatarUrl: string | null; status: "ONLINE" | "OFFLINE"}) => {
    setSelectedFriend(friend);
    setActiveTab("chats");
    setIsOpen(true);
  };

  const handleInviteGame = (friendId: number, initialTimeSecs: number, incrementMs: number) => {
    if (!socket) return;

    setGameActionPending(true);
    setInvitingFriendId(friendId);
    socket.emit("invite_game", { opponentId: friendId, initialTimeSecs, incrementMs });
  };

  const handleCancelInvite = () => {
    if (!socket || !pendingGameId) return;
    socket.emit("cancel_invitation", { gameId: pendingGameId });
    setInvitingFriendId(null);
    setPendingGameId(null);
  };

  const handleAcceptGameInvite = () => {
    if (!socket || !incomingGameInvite) return;

    setGameActionPending(true);
    socket.emit("accept_game", { gameId: incomingGameInvite.gameId });
  };

  const handleDeclineGameInvite = () => {
    if (!socket || !incomingGameInvite) return;
    socket.emit("decline_game", { gameId: incomingGameInvite.gameId });
    setIncomingGameInvite(null);
  };

  useEffect(() => {
    if (!socket) return;

    const handleGameInvitation = (data: GameInvitation) => {
      setIncomingGameInvite(data);
    };

    const handleInviteSent = (data: { gameId: number }) => {
      setPendingGameId(data.gameId);
      setGameActionPending(false);
      showToast("Invitation sent.", "success");
    };

    const handleInvitationPending = (data: { gameId: number; opponentId: number }) => {
      setInvitingFriendId(data.opponentId);
      setPendingGameId(data.gameId);
    };

    const handleInvitationCancelled = () => {
      setIncomingGameInvite(null);
    };

    const handleGameStart = (data: {
      gameId: number;
      whiteId: number;
    }) => {
      setIncomingGameInvite(null);
      setInvitingFriendId(null);
      setPendingGameId(null);
      setGameActionPending(false);
      navigate(`/game/${data.gameId}`, {
        state: { whiteId: data.whiteId },
      });
    };

    const handleInvitationDeclined = () => {
      setInvitingFriendId(null);
      setPendingGameId(null);
      setGameActionPending(false);
    };

    const handleFriendRemoved = (data: { removedBy: number }) => {
      setSelectedFriend((prevFriend) => {
        if (prevFriend?.id === data.removedBy) {
          setActiveTab("friends");
          return null;
        }
        return prevFriend;
      });

      setInvitingFriendId((prevId) => {
        if (prevId === data.removedBy) {
          setPendingGameId(null);
          return null;
        }
        return prevId;
      });

      setIncomingGameInvite((prevInvite) => {
        if (prevInvite?.fromUserId === data.removedBy) {
          return null;
        }
        return prevInvite;
      });
    };

    const handleAvatarUpdated = (data: { userId: number; avatarUrl: string }) => {
      setSelectedFriend((prev) =>
        prev?.id === data.userId ? { ...prev, avatarUrl: data.avatarUrl } : prev
      );
    };

    const handleUsernameChanged = (data: { userId: number; username: string }) => {
      setSelectedFriend((prev) =>
        prev?.id === data.userId ? { ...prev, username: data.username } : prev
      );
    };

    const handleSocketError = () => {
      setInvitingFriendId(null);
      setPendingGameId(null);
      setGameActionPending(false);
    };

    const handleStatusChange = (data: { userId: number; status: "ONLINE" | "OFFLINE" }) => {
      setSelectedFriend((prev) => {
        if (prev && prev.id === data.userId) {
          return { ...prev, status: data.status };
        }
        return prev;
      });
    };

    socket.on("game_invitation", handleGameInvitation);
    socket.on("game_start", handleGameStart);
    socket.on("invitation_declined", handleInvitationDeclined);
    socket.on("game_invitation:sent", handleInviteSent);
    socket.on("invitation_pending", handleInvitationPending);
    socket.on("invitation_cancelled", handleInvitationCancelled);
    socket.on("friend:removed", handleFriendRemoved);
    socket.on("avatar_updated", handleAvatarUpdated);
    socket.on("user_username_changed", handleUsernameChanged);
    socket.on("socket_error", handleSocketError);
    socket.on("user_status_changed", handleStatusChange);

    return () => {
      socket.off("game_invitation", handleGameInvitation);
      socket.off("game_start", handleGameStart);
      socket.off("invitation_declined", handleInvitationDeclined);
      socket.off("game_invitation:sent", handleInviteSent);
      socket.off("invitation_pending", handleInvitationPending);
      socket.off("invitation_cancelled", handleInvitationCancelled);
      socket.off("friend:removed", handleFriendRemoved);
      socket.off("avatar_updated", handleAvatarUpdated);
      socket.off("user_username_changed", handleUsernameChanged);
      socket.off("socket_error", handleSocketError);
      socket.off("user_status_changed", handleStatusChange);
    };
  }, [socket, navigate]);

  const tabClass = (tab: SocialTab) =>
    "px-3 py-1.5 rounded-lg text-sm font-medium border " +
    (activeTab === tab
      ? "bg-tavern-gold text-tavern-black border-tavern-gold"
      : "bg-tavern-ink/40 text-tavern-gold-light border-tavern-divider/40 hover:bg-tavern-ink/70");

  return (
    <>
      {/* open/close button socialModule */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={
          "fixed z-[600] bg-tavern-ink border border-tavern-gold/40 text-sm font-semibold text-tavern-cream shadow-lg hover:bg-tavern-brown " +
          "bottom-4 right-4 rounded-xl px-4 py-3 " +
          "md:bottom-auto md:top-1/2 md:right-0 md:-translate-y-1/2 md:rounded-l-xl md:rounded-r-none md:border-r-0 md:px-3 md:py-4 "
        }
      >
        {isOpen ? "✕" : "👥"}
      </button>

      <aside
        className={
          "bg-tavern-bg shadow-2xl transition-transform duration-300 " +
          "fixed z-[399] inset-0 h-dvh w-screen border-0 " +
          "md:fixed md:z-35 md:top-24 md:inset-y-auto md:bottom-0 md:left-auto md:right-0 md:w-96 md:h-[calc(100vh-96px)] md:border-l md:border-tavern-divider/40 " +
          (isOpen ? "translate-x-0" : "translate-x-full")
        }
      >
        <div className="flex h-full flex-col items-stretch w-full">

          <h2 className="text-2xl text-center p-3">Social</h2>

          {/* to switch tabs */}
          <div className="flex gap-2 justify-center mb-4">
            <button type="button" className={tabClass("friends")} onClick={() => setActiveTab("friends")}>
              Friends
            </button>
            <button type="button" className={tabClass("chats")} onClick={() => setActiveTab("chats")}>
              Chats
            </button>
          </div>

          {/* render active tab */}
          <div className="flex-1 overflow-hidden w-full">

            {activeTab === "friends" && (
              <FriendSection
                onOpenChat={handleOpenChat}
              />
            )}

            {activeTab === "chats" && (
              <div className="h-full">
                <ChatSection
                  selectedFriend={selectedFriend}
                  onInviteGame={handleInviteGame}
                  incomingGameInvite={incomingGameInvite}
                  onAcceptGameInvite={handleAcceptGameInvite}
                  onDeclineGameInvite={handleDeclineGameInvite}
                  gameActionPending={gameActionPending}
                  invitingFriendId={invitingFriendId}
                  onCancelInvite={handleCancelInvite}
                  isSocialOpen={isOpen}
                  activeTab={activeTab}
                />
              </div>
            )}

          </div>
        </div>
      </aside>
    </>
  );
}
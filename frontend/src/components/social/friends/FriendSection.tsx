import { useAuth } from "../../../context/AuthContext";
import { useSocket } from "../../../context/SocketContext";
import { AddFriendForm } from "./AddFriendForm";
import { PendingRequestsList } from "./PendingRequestsList";
import { FriendsList } from "./FriendsList";
import { useFriend } from "../../../hooks/useFriend";

type FriendSectionProps = {
  onOpenChat?: (friend: { id: number; username: string; avatarUrl: string | null; status: "ONLINE" | "OFFLINE" }) => void;
};

export function FriendSection({
  onOpenChat,
}: FriendSectionProps): JSX.Element {
  const { accessToken } = useAuth();
  const { socket } = useSocket();

  const {
    friends,
    pending,
    searchQuery,
    setSearchQuery,
    searchResults,
    searching,
    loading,
    message,
    onSearchUsername,
    onAddFriendById,
    onAccept,
    onReject,
    onRemoveFriend,
  } = useFriend(accessToken, socket);

  return (
    <div className="w-full max-w-md mx-auto p-4">
      {message && <p className="text-tavern-gold-light mb-2 text-sm">{message}</p>}
        
      <AddFriendForm
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        onSearchUsersByUsername={onSearchUsername}
        searchResults={searchResults}
        onAddFriend={onAddFriendById}
        disabled={loading}
        searching={searching}
      />

      <PendingRequestsList
        pending={pending}
        onAccept={onAccept}
        onReject={onReject}
        loading={loading}
      />

      <FriendsList
        friends={friends}
        loading={loading}
        onOpenChat={onOpenChat}
        onRemove={onRemoveFriend}
      />
    </div>
  );
}
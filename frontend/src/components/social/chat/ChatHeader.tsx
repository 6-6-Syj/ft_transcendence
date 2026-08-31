import { Link } from "react-router-dom";

type ChatHeaderProps = {
  selectedFriendId: number | null;
  friendProfile?: { username: string; avatarUrl: string | null; status?: "ONLINE" | "OFFLINE" } | null;
  isBlockedByMe: boolean;
  onBlock: () => void;
  onUnblock: () => void;
};

export function ChatHeader({ selectedFriendId, friendProfile, isBlockedByMe, onBlock, onUnblock }: ChatHeaderProps) {
  return (
    <div className="flex justify-between items-center mb-3 border-b border-tavern-divider/40 pb-3">
        
        <div className="flex items-center gap-3">
          {friendProfile && selectedFriendId ? (
            <>
              {friendProfile.avatarUrl ? (
                <img
                src={`/users/${selectedFriendId}/avatar?v=${friendProfile.avatarUrl ?? 'default'}`} 
                  alt="Avatar"
                  className="h-10 w-10 rounded-full object-cover" />
              ) : (
                <div className="h-10 w-10 rounded-full bg-tavern-ink flex items-center justify-center text-tavern-cream font-bold">
                  {friendProfile.username}
                </div>
              )}

              <Link
                to={`/profile/${friendProfile.username}`}
                className="text-lg font-semibold text-white hover:underline"
              >
                {friendProfile.username}
              </Link>

              <span className={`h-3 w-3 rounded-full ring-2 ring-tavern-bg ${
                  friendProfile.status === "ONLINE" ? "bg-tavern-success" : "bg-tavern-divider"
                }`} />
            </>
          ) : (
            <h2 className="text-xl font-semibold text-tavern-cream">Chat</h2>
          )}
        </div>

        {selectedFriendId && (
          isBlockedByMe ? (
            <button onClick={onUnblock} className="text-xs bg-tavern-danger/20 text-tavern-danger-light border border-tavern-danger rounded px-2 py-1">
              Unblock user
            </button>
          ) : (
            <button onClick={onBlock} className="text-xs text-tavern-gold-light hover:text-tavern-danger-light">
              Block user
            </button>
          )
        )}

    </div>
  );
}
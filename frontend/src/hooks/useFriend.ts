import { useState, useEffect } from "react";
import {
  getFriends,
  getPendingFriendRequests,
  sendFriendRequest,
  acceptFriendRequest,
  rejectFriendRequest,
  removeFriend,
  searchUsersByUsername,
  type Friend,
  type PendingFriendRequest,
  type SearchedUser,
  type UserStatus,
} from "../api/friends";
import { showToast } from "../lib/toast";

export function useFriend(accessToken: string | null, socket: any) {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [pending, setPending] = useState<PendingFriendRequest[]>([]);

  // search user to add friend
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchedUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);

  const refreshAll = async () => {
    if (!accessToken) return;
    setLoading(true);

    try {
      const [friendsData, pendingData] = await Promise.all([
        getFriends(accessToken),
        getPendingFriendRequests(accessToken),
      ]);
      setFriends(friendsData);
      setPending(pendingData);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Error loading data.";
      showToast(msg, "error");
    } finally {
      setLoading(false);
    }
  };

  // load initial friendlist
  useEffect(() => {
    if (accessToken) {
      refreshAll();
    }
  }, [accessToken]);

  // socker listener for game invite
  useEffect(() => {
    if (!socket) return;

    const handleStatusChange = (data: {
      userId: number;
      status: UserStatus;
    }) => {
      setFriends((prevFriends) =>
        prevFriends.map((f) =>
          f.id === data.userId ? { ...f, status: data.status } : f,
        ),
      );
    };

    const handleFriendRequestNew = (data: any) => {
      refreshAll();
    };

    const handleFriendRequestAccepted = (data: any) => {
      refreshAll();
    };

    const handleFriendRequestRejected = (data: any) => {
      refreshAll();
    };

    const handleFriendRemoved = (data: any) => {
      refreshAll();
    };

    const handleAvatarUpdated = (data: {
      userId: number;
      avatarUrl: string;
    }) => {
      setFriends((prevFriends) =>
        prevFriends.map((f) =>
          f.id === data.userId ? { ...f, avatarUrl: data.avatarUrl } : f,
        ),
      );
    };

    const handleUsernameChanged = (data: {
      userId: number;
      username: string;
    }) => {
      setFriends((prevFriends) =>
        prevFriends.map((f) =>
          f.id === data.userId ? { ...f, username: data.username } : f,
        ),
      );
    };

    socket.on("user_status_changed", handleStatusChange);
    socket.on("friend_request:new", handleFriendRequestNew);
    socket.on("friend_request:accepted", handleFriendRequestAccepted);
    socket.on("friend_request:rejected", handleFriendRequestRejected);
    socket.on("friend:removed", handleFriendRemoved);
    socket.on("avatar_updated", handleAvatarUpdated);
    socket.on("user_username_changed", handleUsernameChanged);

    return () => {
      socket.off("user_status_changed", handleStatusChange);

      socket.off("friend_request:new", handleFriendRequestNew);
      socket.off("friend_request:accepted", handleFriendRequestAccepted);
      socket.off("friend_request:rejected", handleFriendRequestRejected);
      socket.off("friend:removed", handleFriendRemoved);
      socket.off("avatar_updated", handleAvatarUpdated);
      socket.off("user_username_changed", handleUsernameChanged);
    };
  }, [socket, accessToken]);

  const onSearchUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accessToken || !searchQuery.trim()) return;

    setSearching(true);

    try {
      const results = await searchUsersByUsername(accessToken, searchQuery);
      setSearchResults(results);
      setMessage(results.length === 0 ? "No user found." : null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Error during search";
      showToast(msg, "error");
    } finally {
      setSearching(false);
    }
  };

  const onAddFriendById = async (userId: number) => {
    if (!accessToken) return;

    try {
      await sendFriendRequest(accessToken, userId);
      await refreshAll();
      showToast("Friend request sent.", "success");

      setSearchQuery("");
      setSearchResults([]);
    } catch (e) {
      const msg =
        e instanceof Error ? e.message : "Error friend pending request";
      showToast(msg, "error");
    }
  };

  const onAccept = async (requesterId: number) => {
    if (!accessToken) return;

    try {
      await acceptFriendRequest(accessToken, requesterId);
      await refreshAll();
      showToast("Friend request accepted.", "success");
    } catch (e) {
      const msg =
        e instanceof Error ? e.message : "Error accept friend request";
      showToast(msg, "error");
    }
  };

  const onReject = async (requesterId: number) => {
    if (!accessToken) return;

    try {
      await rejectFriendRequest(accessToken, requesterId);
      await refreshAll();
      showToast("Friend request declined.", "success");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Error reject request";
      showToast(msg, "error");
    }
  };

  const onRemoveFriend = async (friendId: number) => {
    if (!accessToken) return;

    try {
      await removeFriend(accessToken, friendId);
      await refreshAll();
      showToast("Friend removed.", "success");
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Error remove friend";
      showToast(msg, "error");
    }
  };

  return {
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
  };
}

import { useEffect, useState } from "react";
import { getMyProfile } from "../api/profile";
import type {
  MyProfile,
  ProfileFields,
} from "../api/profile";
import { useAuth } from "../context/AuthContext";
import { useSocket } from "../context/SocketContext";
import { showToast } from "../lib/toast";
import { DataView } from "../components/profil/DataView";
import { EditProfile } from "../components/profil/EditProfile";
import { ChangeEmail } from "../components/profil/ChangeEmail";

export function ProfilePage(): JSX.Element {
  const { user, login: setAuthUser, accessToken } = useAuth();
  const { socket } = useSocket();
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [avatarVersion, setAvatarVersion] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;

    if (!accessToken) {
      showToast("Not authenticated", "error");
      setLoading(false);
      return;
    }

    setLoading(true);

    getMyProfile(accessToken)
      .then((d) => {
        if (!cancelled) setProfile(d);
      })
      .catch((e) => {
        if (!cancelled) showToast("Err Profile: " + e.message, "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  useEffect(() => {
    if (!socket) return;

    const handleUsernameChanged = (data: { userId: number; username: string }) => {
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              gamesAsWhite: prev.gamesAsWhite.map((g) =>
                g.blackId === data.userId
                  ? { ...g, black: { username: data.username } }
                  : g
              ),
              gamesAsBlack: prev.gamesAsBlack.map((g) =>
                g.whiteId === data.userId
                  ? { ...g, white: { username: data.username } }
                  : g
              ),
            }
          : prev
      );
    };

    socket.on("user_username_changed", handleUsernameChanged);
    return () => {
      socket.off("user_username_changed", handleUsernameChanged);
    };
  }, [socket]);

  const handleSaved = (updated: ProfileFields) => {
    setProfile((prev) => (prev ? { ...prev, ...updated } : prev));

    if (user) {
      setAuthUser({
        ...user,
        username: updated.username,
        email: updated.email ?? user.email,
      });
    }
  };

  return (
    <div className="min-h-full flex flex-col items-center gap-4 px-4 sm:px-6 pt-6 md:pt-12 pb-10">
      <h1 className="text-3xl md:text-4xl font-bold text-center">Profile</h1>

      <section className="w-full max-w-2xl rounded-xl border border-tavern-divider/40 bg-tavern-ink/40 p-5">
        <h2 className="mb-1 text-lg font-semibold text-tavern-gold">Account</h2>
        <p className="mt-0 text-tavern-gold-light">Your account details.</p>

        {loading && <p className="text-tavern-gold-light">Loading...</p>}
        {profile && (
          <>
            <DataView
              profile={profile}
              avatarUrl={`/users/${profile.id}/avatar?v=${avatarVersion}`}
              accessToken={accessToken}
              onAvatarChange={() => setAvatarVersion(Date.now())}
              onAvatarUploaded={(avatarUrl) => {
                if (user) setAuthUser({ ...user, avatarUrl });
              }}
            />
            <EditProfile
              current={{ username: profile.username }}
              onSaved={handleSaved}
              accessToken={accessToken}
            />
            <ChangeEmail
              currentEmail={profile.email}
              pendingEmail={profile.pendingEmail}
              hasPassword={profile.hasPassword}
              accessToken={accessToken}
              onRequested={(pending) =>
                setProfile((prev) =>
                  prev ? { ...prev, pendingEmail: pending } : prev,
                )
              }
            />
          </>
        )}
      </section>
    </div>
  );
}

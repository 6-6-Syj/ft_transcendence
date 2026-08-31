import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getUserProfile } from "../api/profile";
import type { PublicProfile } from "../api/profile";
import { useAuth } from "../context/AuthContext";
import { MatchHistory } from "../components/profil/MatchHistory";
import { fmtDate, Row } from "../components/profil/DataView";


export function UserProfilePage(): JSX.Element {
  const { username } = useParams<{ username: string }>();
  const { accessToken } = useAuth();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    if (!accessToken || !username) {
      setError("Not authenticated");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    getUserProfile(username, accessToken)
      .then((d) => {
        if (!cancelled) setProfile(d);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [username, accessToken]);

  return (
    <div className="min-h-full flex flex-col items-center gap-4 px-4 sm:px-6 pt-6 md:pt-12 pb-10">
      <h1 className="text-3xl md:text-4xl font-bold text-center">Profile</h1>

      <section className="w-full max-w-2xl rounded-xl border border-tavern-divider/40 bg-tavern-ink/40 p-5">
        {loading && <p className="text-tavern-gold-light">Loading...</p>}
        {error && <p className="text-tavern-danger-light">{error}</p>}
        {profile && (
          <>
            <div className="mb-3 flex items-center gap-4">
              <img
                src={`/users/${profile.id}/avatar`}
                alt="Profile avatar"
                className="h-[72px] w-[72px] rounded-full border border-tavern-divider/40 bg-tavern-bg object-cover"
              />
              <div className="font-bold text-tavern-cream">{profile.username}</div>
            </div>

            <h3 className="mt-4 mb-2 text-[15px] text-tavern-gold-light">Identity</h3>
            <dl className="m-0 flex flex-col gap-1.5">
              <Row label="Username" value={profile.username} />
              <Row label="Member since" value={fmtDate(profile.createdAt)} />
            </dl>

            <MatchHistory profile={profile} />
          </>
        )}
      </section>
    </div>
  );
}

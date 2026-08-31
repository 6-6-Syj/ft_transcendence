import React, { useState } from "react";
import { uploadAvatar } from "../../api/profile";
import type { MyProfile } from "../../api/profile";
import { showToast } from "../../lib/toast";
import { MatchHistory } from "./MatchHistory";

const ALLOWED_AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function DataView({
  profile,
  avatarUrl,
  accessToken,
  onAvatarChange,
  onAvatarUploaded,
}: {
  profile: MyProfile;
  avatarUrl: string | null;
  accessToken: string | null;
  onAvatarChange: () => void;
  onAvatarUploaded: (avatarUrl: string) => void;
}): JSX.Element {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !accessToken) return;

    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      const msg = "Only JPEG, PNG or WEBP images are allowed.";
      setUploadError(msg);
      showToast(msg);
      return;
    }

    const MAX_SIZE_MO = 1;
    const fileSizeInMo = file.size / (1024 * 1024);

    if (fileSizeInMo > MAX_SIZE_MO) {
      const msg = `File is too big (Max ${MAX_SIZE_MO} Mo).`;
      setUploadError(msg);
      showToast(msg);
      return;
    }

    setUploadError(null);
    setUploading(true);
    try {
      const updatedUser = await uploadAvatar(file, accessToken);
      onAvatarChange();
      if (updatedUser?.avatarUrl) {
        onAvatarUploaded(updatedUser.avatarUrl);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Image upload failed.";

      setUploadError(msg);
      showToast(msg);
    } finally {
      setUploading(false);
    }
  };

  return (
    <>
      <div className="mb-3 flex items-center gap-4">
        <img
          src={avatarUrl ?? undefined}
          alt="Profile avatar"
          className="h-[72px] w-[72px] rounded-full border border-tavern-divider/40 bg-tavern-bg object-cover"
        />
        <div>
          <div className="font-bold text-tavern-cream">{profile.username}</div>
          <div className="text-[13px] text-tavern-gold-light">{profile.email}</div>
          <label className="mt-1.5 inline-block cursor-pointer rounded-md border border-tavern-gold-light/30 bg-tavern-bg px-2.5 py-1 text-xs text-tavern-gold-light hover:bg-tavern-ink/60">
            {uploading ? "Uploading..." : "Change avatar"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={onFile}
              disabled={uploading}
              className="hidden"
            />
          </label>
          {uploadError && (
            <div className="mt-1 text-[13px] text-tavern-danger-light">
              {uploadError}
            </div>
          )}
        </div>
      </div>

      <h3 className="mt-4 mb-2 text-[15px] text-tavern-gold-light">Identity</h3>
      <dl className="m-0 flex flex-col gap-1.5">
        <Row label="Username" value={profile.username} />
        <Row label="Email" value={profile.email} />
        {profile.pendingEmail && (
          <Row label="Pending email" value={profile.pendingEmail} />
        )}
        <Row label="Member since" value={fmtDate(profile.createdAt)} />
      </dl>

      <MatchHistory profile={profile} />
    </>
  );
}

export function Row({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <div className="flex gap-3">
      <dt className="min-w-[160px] text-tavern-gold-light">{label}</dt>
      <dd className="m-0">{value}</dd>
    </div>
  );
}

export function fmtDate(iso: string): string {
  return new Date(iso).toLocaleString("en-GB");
}
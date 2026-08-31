import React, { useState } from "react";
import { updateProfile } from "../../api/profile";
import type { ProfileFields, UpdateProfileInput } from "../../api/profile";
import { showToast } from "../../lib/toast";
import { validateUsername, normalizeUsername } from "../../lib/validation";

export function EditProfile({
  current,
  onSaved,
  accessToken,
}: {
  current: { username: string };
  onSaved: (p: ProfileFields) => void;
  accessToken: string | null;
}): JSX.Element {
  const [username, setUsername] = useState(current.username);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);

    if (!accessToken) {
      showToast("Not authenticated");
      return;
    }

    const normalizedUsername = normalizeUsername(username);
    const input: UpdateProfileInput = {};
    if (normalizedUsername !== current.username)
      input.username = normalizedUsername;
    if (Object.keys(input).length === 0) return;

    if (input.username !== undefined) {
      const usernameError = validateUsername(input.username);
      if (usernameError) {
        showToast(usernameError);
        return;
      }
    }

    setSaving(true);
    try {
      const updated = await updateProfile(input, accessToken);
      onSaved(updated);
      setSaved(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Updating error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="mt-2 flex max-w-xs flex-col gap-2.5" noValidate>
      <h3 className="mt-4 mb-2 text-[15px] text-tavern-gold-light">Edit profile</h3>
      <input
        value={username}
        onChange={(e) => setUsername(e.target.value)}
        placeholder="Username"
        className="w-full rounded-md border border-tavern-gold-light/30 bg-tavern-bg px-3 py-2.5 text-tavern-cream outline-none focus:border-tavern-gold"
      />
      {saved && <p className="m-0 text-tavern-success-light">Saved.</p>}
      <button
        type="submit"
        disabled={saving}
        className="self-start rounded-md border-2 border-tavern-gold bg-tavern-ink px-3.5 py-2 font-semibold text-tavern-cream transition hover:bg-tavern-gold hover:text-tavern-black disabled:opacity-60"
      >
        {saving ? "..." : "Save changes"}
      </button>
    </form>
  );
}

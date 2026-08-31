import React, { useState } from "react";
import { showToast } from "../../lib/toast";
import { requestEmailChange } from "../../api/auth";
import {
  validateEmail,
  validatePassword,
  normalizeEmail,
} from "../../lib/validation";

export function ChangeEmail({
  currentEmail,
  hasPassword,
  accessToken,
  onRequested,
}: {
  currentEmail: string;
  pendingEmail: string | null;
  hasPassword: boolean;
  accessToken: string | null;
  onRequested: (pendingEmail: string) => void;
}): JSX.Element {
  const [newEmail, setNewEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sending, setSending] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!accessToken) {
      showToast("Not authenticated");
      return;
    }

    const target = normalizeEmail(newEmail);
    const emailError = validateEmail(target);
    if (emailError) {
      showToast(emailError);
      return;
    }
    if (target === currentEmail.toLowerCase()) {
      showToast("This is already your email address.");
      return;
    }

    const passwordError = validatePassword(password);
    if (passwordError) {
      showToast(passwordError);
      return;
    }

    setSending(true);
    try {
      const { message } = await requestEmailChange(
        target,
        password,
        accessToken,
      );
      showToast(message, "success");
      setNewEmail("");
      setPassword("");
      onRequested(target);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Email change failed";
      showToast(msg);
    } finally {
      setSending(false);
    }
  };

  if (!hasPassword) {
    return (
      <>
        <h3 className="mt-4 mb-2 text-[15px] text-tavern-gold-light">Change email</h3>
        <p className="m-0 text-[13px] text-tavern-gold-light">
          Not available for accounts signed in with Google.
        </p>
      </>
    );
  }

  return (
    <form onSubmit={submit} className="mt-2 flex max-w-xs flex-col gap-2.5" noValidate>
      <h3 className="mt-4 mb-2 text-[15px] text-tavern-gold-light">Change email</h3>
      <input
        type="email"
        value={newEmail}
        onChange={(e) => setNewEmail(e.target.value)}
        placeholder="New email"
        autoComplete="email"
        required
        className="w-full rounded-md border border-tavern-gold-light/30 bg-tavern-bg px-3 py-2.5 text-tavern-cream outline-none focus:border-tavern-gold"
      />
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Current password"
        autoComplete="current-password"
        required
        className="w-full rounded-md border border-tavern-gold-light/30 bg-tavern-bg px-3 py-2.5 text-tavern-cream outline-none focus:border-tavern-gold"
      />
      <button
        type="submit"
        disabled={sending}
        className="self-start rounded-md border-2 border-tavern-gold bg-tavern-ink px-3.5 py-2 font-semibold text-tavern-cream transition hover:bg-tavern-gold hover:text-tavern-black disabled:opacity-60"
      >
        {sending ? "..." : "Send confirmation link"}
      </button>
    </form>
  );
}

import React, { useState } from "react";
import { resetPassword } from "../../api/auth";

import { AuthLayout } from "../../components/layout/AuthLayout";
import { AuthButton } from "../../components/auth/AuthButton";
import { AuthInput } from "../../components/auth/AuthInput";
import { showToast } from "../../lib/toast";
import { validatePassword, validatePasswordsMatch } from "../../lib/validation";

interface ResetPasswordPageProps {
  token: string;
  onPasswordChanged: () => void;
}

export function ResetPasswordPage({
  token,
  onPasswordChanged,
}: ResetPasswordPageProps): JSX.Element {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const passwordError = validatePassword(password);
    if (passwordError) {
      showToast(passwordError, "error");
      return;
    }

    const matchError = validatePasswordsMatch(password, confirmPassword);
    if (matchError) {
      showToast(matchError, "error");
      return;
    }

    setLoading(true);
    try {
      await resetPassword(token, password);
      showToast("Password updated.", "success");
      onPasswordChanged();
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error during reset", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="New password" 
      subtitle="Choose new password."
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <AuthInput
          label="New password"
          name="password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <AuthInput
          label="Confirm password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />

        <AuthButton type="submit" disabled={loading}>
          {loading ? "..." : "Reset password"}
        </AuthButton>
      </form>
    </AuthLayout>
  );
}
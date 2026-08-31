import React, { useState } from "react";
import { requestPasswordReset } from "../../api/auth";

import { AuthLayout } from "../../components/layout/AuthLayout";
import { AuthButton } from "../../components/auth/AuthButton";
import { AuthInput } from "../../components/auth/AuthInput";
import { showToast } from "../../lib/toast";
import { validateEmail, normalizeEmail } from "../../lib/validation";

interface ForgotPasswordPageProps {
  onBackToLogin: () => void;
}

export function ForgotPasswordPage({
  onBackToLogin,
}: ForgotPasswordPageProps): JSX.Element {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
  
    const normalizedEmail = normalizeEmail(email);
    const emailError = validateEmail(normalizedEmail);
    setError(emailError ?? undefined);
    if (emailError) return;

    setLoading(true);
    try {
      await requestPasswordReset(normalizedEmail);
      setSent(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Error sending", "error");
    } finally {
      setLoading(false);
    }
  };

  return (

    <AuthLayout
          title="Forgot password"
          subtitle="Enter your email, and we will send you a reset link.."
    >
        
        {sent ? (
          <div className="space-y-4 text-center">
            <p className="text-sm text-tavern-gold-light">
              If an account exists with{" "}
              <span className="font-semibold text-tavern-cream">{normalizeEmail(email)}</span>,
              you will receive an email with the link.
            </p>
            <AuthButton type="button" variant="secondary" onClick={onBackToLogin}>
              Back to log-in
            </AuthButton>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <AuthInput
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (error) setError(undefined);
            }}
            required
          />

          <AuthButton type="submit" disabled={loading}>
            {loading ? "Sending..." : "Send link"}
          </AuthButton>

          <AuthButton type="button" variant="secondary" onClick={onBackToLogin}>
            Back to log-in
          </AuthButton>
        </form>
      )}
    </AuthLayout>
  );
}
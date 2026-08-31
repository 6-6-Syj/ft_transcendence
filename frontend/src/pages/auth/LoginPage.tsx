import React, { useState } from "react";
import { FcGoogle } from "react-icons/fc";
import { login } from "../../api/auth";
import type { User } from "../../context/AuthContext";

import { AuthLayout } from "../../components/layout/AuthLayout";
import { AuthButton } from "../../components/auth/AuthButton";
import { AuthInput } from "../../components/auth/AuthInput";
import { showToast } from "../../lib/toast";
import {
  validateEmail,
  validatePassword,
  normalizeEmail,
} from "../../lib/validation";

interface LoginPageProps {
  onLoggedIn: (userData: User, token: string) => void;
  onGoToRegister: () => void;
  onGoToForgotPassword: () => void;
}

export function LoginPage({
  onLoggedIn,
  onGoToRegister,
  onGoToForgotPassword,
}: LoginPageProps): JSX.Element {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const normalizedEmail = normalizeEmail(email);
    const emailError = validateEmail(normalizedEmail);
    if (emailError) {
      showToast(emailError, "error");
      return;
    }

    const passwordError = validatePassword(password);
    if (passwordError) {
      showToast(passwordError, "error");
      return;
    }

    setLoading(true);
    try {
      const data = await login(normalizedEmail, password);
      onLoggedIn(
        { id: data.id, username: data.username, email: normalizedEmail },
        data.accessToken,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Login failed", "error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Log-in" subtitle="Log-in to access the dashboard.">
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <AuthInput
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <AuthInput
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <AuthButton type="submit" disabled={loading}>
          {loading ? "Connect..." : "Log-in"}
        </AuthButton>

        <div className="flex items-center gap-3 text-xs text-tavern-gold-light">
          <span className="h-px flex-1 bg-tavern-gold-light/20" />
          or
          <span className="h-px flex-1 bg-tavern-gold-light/20" />
        </div>

        <button
          type="button"
          onClick={() => {
            window.location.href = "/auth/google";
          }}
          className="flex cursor-pointer w-full items-center justify-center gap-2 rounded-md border border-tavern-gold-light/30 bg-parchment-light px-4 py-2 font-semibold text-tavern-black transition hover:opacity-90"
        >
          <FcGoogle size={18} />
          Log-in with Google
        </button>

        <div className="flex flex-wrap items-center justify-between text-sm">
          <button
            type="button"
            onClick={onGoToForgotPassword}
            className="text-tavern-gold-light hover:text-tavern-cream p-4"
          >
            Forgot password ?
          </button>
          <button
            type="button"
            onClick={onGoToRegister}
            className="text-tavern-gold hover:opacity-90 p-4"
          >
            Create account
          </button>
        </div>
      </form>
    </AuthLayout>
  );
}

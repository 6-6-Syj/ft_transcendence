import React, { useState } from "react";
import { register } from "../../api/auth";

import { AuthLayout } from "../../components/layout/AuthLayout";
import { AuthButton } from "../../components/auth/AuthButton";
import { AuthInput } from "../../components/auth/AuthInput";
import { showToast } from "../../lib/toast";
import {
  validateUsername,
  validateEmail,
  validatePassword,
  normalizeUsername,
  normalizeEmail,
} from "../../lib/validation";

interface RegisterPageProps {
  onRegistered: () => void;
  onGoToLogin: () => void;
}

export function RegisterPage({
  onRegistered,
  onGoToLogin,
}: RegisterPageProps): JSX.Element {
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const normalizedUsername = normalizeUsername(username);
    const usernameError = validateUsername(normalizedUsername);
    if (usernameError) {
      showToast(usernameError, "error");
      return;
    }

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
      await register(normalizedUsername, normalizedEmail, password);
      showToast("Account created. Please verify your email.", "success");
      onRegistered();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Registration failed",
        "error",
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout title="Sign-up" subtitle="Sign-up to play.">
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <AuthInput
          label="Username"
          name="username"
          type="text"
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
        />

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
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <AuthButton type="submit" disabled={loading}>
          {loading ? "Registration..." : "Sign-up"}
        </AuthButton>

        <div className="flex flex-wrap items-center justify-between text-sm">
          <button
            type="button"
            onClick={onGoToLogin}
            className="text-tavern-gold-light hover:text-tavern-cream p-4"
          >
            Already have an account ? Log-in
          </button>
        </div>
      </form>
    </AuthLayout>
  );
}

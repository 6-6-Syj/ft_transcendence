import { useState } from "react";
import { AuthLayout } from "../../components/layout/AuthLayout";
import { AuthButton } from "../../components/auth/AuthButton";

interface Props {
  token: string;
  onGoToLogin: () => void;
}

export function VerifyEmailPage({ token, onGoToLogin }: Props) {
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  const handleVerify = async () => {
    setStatus("loading");

    try {
      const res = await fetch("/auth/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });

      const data = await res.json();

      if (res.ok) {
        setStatus("success");
        setMessage(data.message || "Email verified!");
      } else {
        setStatus("error");
        setMessage(data.message || "Invalid or expired token.");
      }
    } catch {
      setStatus("error");
      setMessage("Network error.");
    }
  };

  if (status === "success") {
    return (
      <AuthLayout title="Email verified!" subtitle={message}>
        <div className="space-y-4 text-center">
          <p className="text-4xl">✅</p>
          <AuthButton type="button" onClick={onGoToLogin}>
            Log in
          </AuthButton>
        </div>
      </AuthLayout>
    );
  }

  if (status === "error") {
    return (
      <AuthLayout title="Verification error">
        <div className="space-y-4 text-center">
          <p className="text-4xl">❌</p>
          <p className="text-sm text-tavern-gold-light">{message}</p>
          <AuthButton type="button" variant="secondary" onClick={onGoToLogin}>
            Back to log-in
          </AuthButton>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Email verification"
      subtitle="Click the button to activate your account."
    >
      <div className="space-y-4 text-center">

        <AuthButton type="button" disabled={status === "loading"} onClick={handleVerify}>
          {status === "loading" ? "Verifying..." : "Verify my email"}
        </AuthButton>

      </div>
    </AuthLayout>
  );
}
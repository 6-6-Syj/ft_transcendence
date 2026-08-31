import { useState } from "react";
import { confirmEmailChange } from "../../api/auth";
import { AuthLayout } from "../../components/layout/AuthLayout";
import { AuthButton } from "../../components/auth/AuthButton";

interface Props {
  token: string;
  onGoToLogin: () => void;
}

export function ConfirmEmailChangePage({ token, onGoToLogin }: Props): JSX.Element {
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");

  const handleConfirm = async () => {
    setStatus("loading");
    try {
      const res = await confirmEmailChange(token);
      setStatus("success");
      setMessage(res.message || "Your email has been successfully updated.");
    } catch (err) {
      setStatus("error");
      setMessage(
        err instanceof Error ? err.message : "Invalid or expired link.",
      );
    }
  };

  if (status === "success") {
    return (
      <AuthLayout title="Email Updated!" subtitle={message}>
        <div className="space-y-4 text-center">
          <p className="text-4xl">✅</p>
          <AuthButton type="button" onClick={onGoToLogin}>
            Sign In Again
          </AuthButton>
        </div>
      </AuthLayout>
    );
  }

  if (status === "error") {
    return (
      <AuthLayout title="Email Change Failed">
        <div className="space-y-4 text-center">
          <p className="text-4xl">❌</p>
          <p className="text-sm text-secondary-foreground">{message}</p>
          <AuthButton type="button" variant="secondary" onClick={onGoToLogin}>
            Back to Sign In
          </AuthButton>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Confirm Your New Email Address"
      subtitle="All active sessions will be signed out. You'll need to sign in again using this email address."
    >
      <div className="space-y-4 text-center">
        <AuthButton
          type="button"
          disabled={status === "loading" || !token}
          onClick={handleConfirm}
        >
          {status === "loading" ? "Confirming..." : "Confirm Email"}
        </AuthButton>
      </div>
    </AuthLayout>
  );
}

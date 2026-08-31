// Auth API - login, register, refresh and OAuth callback handling.

async function extractError(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { message?: string | string[] };
    if (Array.isArray(body.message)) return body.message.join(", ");
    if (body.message) return body.message;
  } catch {
  }
  return `Error ${res.status}`;
}

export interface LoginResponse {
  id: number;
  username: string;
  accessToken: string;
}

export interface RefreshResponse {
  accessToken: string;
}

export interface ProfileResponse {
  id: number;
  username: string;
  email: string;
  avatarUrl?: string;
}

export interface AvatarResponse {
  avatarUrl: string | null;
}

export async function register(
  username: string,
  email: string,
  password: string,
): Promise<void> {
  const res = await fetch("/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ username, email, password }),
  });
  if (!res.ok) throw new Error(await extractError(res));
}

// 
export async function login(
  email: string,
  password: string,
): Promise<LoginResponse> {
  const res = await fetch("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(await extractError(res));

  const data = (await res.json()) as LoginResponse;
  return data;
}

// 
export async function refresh(): Promise<RefreshResponse> {
  const res = await fetch("/auth/refresh", {
    method: "POST",
    credentials: "include",
  });

  if (!res.ok) throw new Error(await extractError(res));

  const data = (await res.json()) as { accessToken: string | null };
  if (!data.accessToken) throw new Error("No active session");
  return data as RefreshResponse;
}

export async function requestPasswordReset(email: string): Promise<void> {
  const res = await fetch(`/auth/forgot-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });

  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.message || "Error");
  }
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  const res = await fetch(`/auth/reset-password`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, password: newPassword }),
  });

  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.message || "Error");
  }
}

export async function requestEmailChange(
  newEmail: string,
  currentPassword: string,
  accessToken: string,
): Promise<{ message: string }> {
  const res = await fetch("/auth/email-change", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + accessToken,
    },
    credentials: "include",
    body: JSON.stringify({ newEmail, currentPassword }),
  });

  if (!res.ok) throw new Error(await extractError(res));

  return (await res.json()) as { message: string };
}

export async function confirmEmailChange(
  token: string,
): Promise<{ message: string }> {
  const res = await fetch("/auth/email-change/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });

  if (!res.ok) throw new Error(await extractError(res));

  return (await res.json()) as { message: string };
}

export async function fetchMyProfile(
  accessToken: string,
): Promise<ProfileResponse> {
  const res = await fetch("/users/me", {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + accessToken,
    },
    credentials: "include",
  });

  if (!res.ok) {
    throw new Error("Unable to fetch profile");
  }

  return (await res.json()) as ProfileResponse;
}
import {
  Routes,
  Route,
  Navigate,
  useNavigate,
  useSearchParams,
  useParams,
  useLocation,
} from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import { HomePage } from "./pages/HomePage";
import { DashboardPage } from "./pages/DashboardPage";
import { LoginPage } from "./pages/auth/LoginPage";
import { RegisterPage } from "./pages/auth/RegisterPage";
import { GamePage } from "./pages/GamePage";
import { ProfilePage } from "./pages/ProfilePage";
import { UserProfilePage } from "./pages/UserProfilePage";
import { VerifyEmailPage } from "./pages/auth/VerifyEmailPage";
import { ForgotPasswordPage } from "./pages/auth/ForgotPasswordPage";
import { ResetPasswordPage } from "./pages/auth/ResetPasswordPage";
import { ConfirmEmailChangePage } from "./pages/auth/ConfirmEmailChangePage";
import { PrivacyPage } from "./pages/legal/PrivacyPage";
import { TermsPage } from "./pages/legal/TermsPage";
import { NavBar } from "./components/NavBar";
import { Footer } from "./components/Footer";
import { SocialModule } from "./components/social/SocialModule";
import { useEffect, useRef } from "react";
import { ReplayPage } from "./pages/ReplayPage";
import { useSocket } from "./context/SocketContext";
import { showToast } from "./lib/toast";

function PublicRoute({
  authed,
  children,
}: {
  authed: boolean;
  children: React.ReactNode;
}) {
  return authed ? <Navigate to="/dashboard" replace /> : <>{children}</>;
}

// Same route (/game/:gameId) for every game, so React Router reuses the component
// when only the id changes.
function KeyedGamePage({ onBack }: { onBack: () => void }) {
  const { gameId } = useParams();
  return <GamePage key={gameId ?? "bot"} onBack={onBack} />;
}

// The app-level bootstrap in AuthProvider (gated on `initializing` in App)
// already resolves `authed` before any route renders, so this only needs to
// read the result — re-checking here would fire a second, redundant
// /auth/refresh call (and a second 401 in the console) for logged-out users.
function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { authed } = useAuth();
  return authed ? <>{children}</> : <Navigate to="/" replace />;
}

function PrivateLayout({
  username,
  userId,
  onLogout,
  children,
}: {
  username: string | null;
  userId: number | null;
  onLogout: () => Promise<void> | void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col text-tavern-cream">
      <NavBar username={username} userId={userId} onLogout={onLogout} />

      <div className="flex flex-1 overflow-hidden">
        <main className="flex-1 overflow-auto p-4">{children}</main>

        <SocialModule />
      </div>
    </div>
  );
}

export function App(): JSX.Element {
  const {
    authed,
    user,
    logout,
    login: setAuthUser,
    refreshSession,
    initializing,
  } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;
  const { socket } = useSocket();

  /*
    A player who dropped out of an ongoing game is sent back to its board on
    reconnection. This has to live above the routes: the game page listens to
    game_reconnected too, but only once it is mounted, so it cannot bring back a
    player who is sitting on another page.
  */
  useEffect(() => {
    if (!socket) return;
    const onGameReconnected = (data: { gameId: number; whiteId: number }) => {
      const target = `/game/${data.gameId}`;
      if (pathnameRef.current === target) return; // already there, let the page sync
      navigate(target, { state: { whiteId: data.whiteId } });
    };
    socket.on("game_reconnected", onGameReconnected);
    return () => {
      socket.off("game_reconnected", onGameReconnected);
    };
  }, [socket, navigate]);

  useEffect(() => {
    if (!socket) return;

    const handleSocketError = (errorMessage: string) => {
      showToast(errorMessage, "error");
    };

    socket.on("socket_error", handleSocketError);
    return () => {
      socket.off("socket_error", handleSocketError);
    };
  }, [socket, showToast]);

  useEffect(() => {
    if (searchParams.get("oauth") !== "success") return;
    (async () => {
      try {
        await refreshSession();
        navigate("/dashboard", { replace: true });
      } catch {
        navigate("/login", { replace: true });
      }
    })();
  }, [searchParams, refreshSession, navigate]);

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      navigate("/", { replace: true });
    }
  };

  if (initializing) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-900 text-white">
        Loading...
      </div>
    );
  }

  return (
    <div className="relative min-h-screen flex flex-col">
      <div className="pointer-events-none fixed inset-0 -z-10 flex items-center justify-center bg-tavern-bg">
        <img
          src="/PAWN.png"
          alt=""
          aria-hidden="true"
          className="w-[900px] max-w-none object-contain opacity-65 scale-150 translate-y-30 blur-xs"
        />
      </div>

      <Routes>
        <Route
          path="/"
          element={authed ? <Navigate to="/dashboard" replace /> : <HomePage />}
        />

        <Route
          path="/login"
          element={
            <PublicRoute authed={authed}>
              <LoginPage
                onLoggedIn={(u, token) => {
                  setAuthUser(u, token);
                  navigate("/dashboard");
                }}
                onGoToRegister={() => navigate("/register")}
                onGoToForgotPassword={() => navigate("/forgot")}
              />
            </PublicRoute>
          }
        />

        <Route
          path="/register"
          element={
            <PublicRoute authed={authed}>
              <RegisterPage
                onRegistered={() => navigate("/login")}
                onGoToLogin={() => navigate("/login")}
              />
            </PublicRoute>
          }
        />

        <Route
          path="/forgot"
          element={
            <PublicRoute authed={authed}>
              <ForgotPasswordPage onBackToLogin={() => navigate("/login")} />
            </PublicRoute>
          }
        />

        {/* reachable for any user connected or not */}
        <Route
          path="/reset-password"
          element={
            <ResetPasswordPage
              token={searchParams.get("token") ?? ""}
              onPasswordChanged={() => navigate("/login")}
            />
          }
        />

        {/* le lien arrive par mail et mon back revoke les tokens */}
        <Route
          path="/confirm-email-change"
          element={
            <ConfirmEmailChangePage
              token={searchParams.get("token") ?? ""}
              onGoToLogin={async () => {
                await logout();
                navigate("/login", { replace: true });
              }}
            />
          }
        />

        <Route
          path="/verify-email"
          element={
            <PublicRoute authed={authed}>
              <VerifyEmailPage
                token={searchParams.get("token") ?? ""}
                onGoToLogin={() => navigate("/login")}
              />
            </PublicRoute>
          }
        />

        {/* enlever */}
        <Route
          path="/dashboard"
          element={
            <PrivateRoute>
              <PrivateLayout
                username={user?.username ?? null}
                userId={user?.id ?? null}
                onLogout={handleLogout}
              >
                <DashboardPage />
              </PrivateLayout>
            </PrivateRoute>
          }
        />

        <Route
          path="/game/:gameId"
          element={
            <PrivateRoute>
              <PrivateLayout
                username={user?.username ?? null}
                userId={user?.id ?? null}
                onLogout={handleLogout}
              >
                <KeyedGamePage onBack={() => navigate("/dashboard")} />
              </PrivateLayout>
            </PrivateRoute>
          }
        />

        <Route
          path="/game"
          element={
            <PrivateRoute>
              <PrivateLayout
                username={user?.username ?? null}
                userId={user?.id ?? null}
                onLogout={handleLogout}
              >
                <KeyedGamePage onBack={() => navigate("/dashboard")} />
              </PrivateLayout>
            </PrivateRoute>
          }
        />

        <Route
          path="/profile"
          element={
            <PrivateRoute>
              <PrivateLayout
                username={user?.username ?? null}
                userId={user?.id ?? null}
                onLogout={handleLogout}
              >
                <ProfilePage />
              </PrivateLayout>
            </PrivateRoute>
          }
        />

        <Route
          path="/profile/:username"
          element={
            <PrivateRoute>
              <PrivateLayout
                username={user?.username ?? null}
                userId={user?.id ?? null}
                onLogout={handleLogout}
              >
                <UserProfilePage />
              </PrivateLayout>
            </PrivateRoute>
          }
        />

        <Route
          path="/game/:gameId/replay"
          element={
            <PrivateRoute>
              <PrivateLayout
                username={user?.username ?? null}
                userId={user?.id ?? null}
                onLogout={handleLogout}
              >
                <ReplayPage />
              </PrivateLayout>
            </PrivateRoute>
          }
        />

        <Route path="/privacy" element={<PrivacyPage />} />
        <Route path="/terms" element={<TermsPage />} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <Footer />
    </div>
  );
}

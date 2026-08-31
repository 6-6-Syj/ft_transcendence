import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { io, Socket } from "socket.io-client";
import { useAuth } from "./AuthContext";

interface SocketContextType {
  socket: Socket | null;
}

const SocketContext = createContext<SocketContextType | null>(null);

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const { authed, accessToken, updateUser } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const tokenRef = useRef<string | null>(accessToken);
  tokenRef.current = accessToken;
  const hasToken = !!accessToken;

  useEffect(() => {
    if (!authed || !hasToken) {
      setSocket(null);
      return;
    }

    // same origin, nginx/Vite backend proxy
    // becomes wss automatically over HTTPS
    const s = io({
      auth: { token: tokenRef.current },
    });
    socketRef.current = s;

    // sync username on other tab/device
    s.on(
      "user_username_changed",
      (data: { userId: number; username: string }) => {
        updateUser({ username: data.username });
      },
    );
    setSocket(s);

    return () => {
      s.disconnect();
      socketRef.current = null;
      setSocket(null);
    };
  }, [authed, hasToken, updateUser]);

  useEffect(() => {
    if (!socketRef.current || !accessToken) return;
    socketRef.current.auth = { token: accessToken };
  }, [accessToken]);

  return (
    <SocketContext.Provider value={{ socket }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const context = useContext(SocketContext);
  if (!context) throw new Error("useSocket must be used in a SocketProvider");
  return context;
}

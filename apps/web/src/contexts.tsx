import { createContext, useContext, useMemo, useState, type PropsWithChildren } from "react";
import { setAccessToken, type User } from "./api";

interface AuthValue {
  user: User | null;
  login: (user: User, token: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<{ user: User; token: string } | null>(null);
  const value = useMemo<AuthValue>(() => ({
    user: session?.user ?? null,
    login: (user, token) => {
      setAccessToken(token);
      setSession({ user, token });
    },
    logout: () => {
      setAccessToken(null);
      setSession(null);
    },
  }), [session]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}

interface ToastValue {
  notify: (message: string, kind?: "success" | "error") => void;
}
const ToastContext = createContext<ToastValue | null>(null);

export function ToastProvider({ children }: PropsWithChildren) {
  const [toast, setToast] = useState<{ message: string; kind: "success" | "error" } | null>(null);
  const value = useMemo<ToastValue>(() => ({
    notify: (message, kind = "success") => {
      setToast({ message, kind });
      window.setTimeout(() => setToast(null), 3200);
    },
  }), []);
  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && <div role="status" className={`toast ${toast.kind}`}>{toast.message}</div>}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used within ToastProvider");
  return context;
}

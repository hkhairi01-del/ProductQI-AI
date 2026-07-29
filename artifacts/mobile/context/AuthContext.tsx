import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const AUTH_TOKEN_KEY = 'productintel:auth_token';
const AUTH_USER_KEY = 'productintel:auth_user';

const getBase = () => `https://${process.env.EXPO_PUBLIC_DOMAIN}/api/auth`;

export interface AuthUser {
  id: number;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  emailVerified: boolean;
  provider: string;
  createdAt: string;
  updatedAt: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, name?: string) => Promise<void>;
  signOut: () => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
  updateProfile: (updates: { name?: string; avatarUrl?: string }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function authFetch<T>(
  path: string,
  options: RequestInit,
): Promise<T> {
  const res = await fetch(`${getBase()}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
  });
  const body = await res.json() as Record<string, unknown>;
  if (!res.ok) {
    throw new Error((body.error as string) ?? `Request failed (${res.status})`);
  }
  return body as T;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Restore auth state from storage on mount
  useEffect(() => {
    (async () => {
      try {
        const [storedToken, storedUser] = await Promise.all([
          AsyncStorage.getItem(AUTH_TOKEN_KEY),
          AsyncStorage.getItem(AUTH_USER_KEY),
        ]);
        if (storedToken && storedUser) {
          setToken(storedToken);
          setUser(JSON.parse(storedUser) as AuthUser);
        }
      } catch {
        // Ignore storage errors — app works unauthenticated
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  const persist = useCallback(async (t: string, u: AuthUser) => {
    setToken(t);
    setUser(u);
    await Promise.all([
      AsyncStorage.setItem(AUTH_TOKEN_KEY, t),
      AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(u)),
    ]);
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const data = await authFetch<{ user: AuthUser; token: string }>('/signin', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    await persist(data.token, data.user);
  }, [persist]);

  const signUp = useCallback(async (email: string, password: string, name?: string) => {
    const data = await authFetch<{ user: AuthUser; token: string }>('/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, name }),
    });
    await persist(data.token, data.user);
  }, [persist]);

  const signOut = useCallback(async () => {
    if (token) {
      try {
        await authFetch('/signout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      } catch {
        // Best-effort — clear local state regardless
      }
    }
    setToken(null);
    setUser(null);
    await Promise.all([
      AsyncStorage.removeItem(AUTH_TOKEN_KEY),
      AsyncStorage.removeItem(AUTH_USER_KEY),
    ]);
  }, [token]);

  const forgotPassword = useCallback(async (email: string) => {
    await authFetch('/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }, []);

  const updateProfile = useCallback(async (updates: { name?: string; avatarUrl?: string }) => {
    if (!token) throw new Error('Not authenticated');
    const data = await authFetch<{ user: AuthUser }>('/me', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(updates),
    });
    setUser(data.user);
    await AsyncStorage.setItem(AUTH_USER_KEY, JSON.stringify(data.user));
  }, [token]);

  return (
    <AuthContext.Provider
      value={{ user, token, isLoading, signIn, signUp, signOut, forgotPassword, updateProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

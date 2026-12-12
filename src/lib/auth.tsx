import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, getAuthToken, setAuthToken, type AuthUser, type Merchant, type PlanId } from './api';
import { supabase } from './supabase';

interface AuthContextValue {
  user: AuthUser | null;
  merchant: Merchant | null;
  loading: boolean;
  refresh: () => Promise<void>;
  login: (email: string, password: string) => Promise<{ user: AuthUser; merchant: Merchant | null }>;
  signup: (payload: {
    email: string;
    password: string;
    fullName: string;
    businessName: string;
    whatsappNumber?: string;
    category?: string;
    city?: string;
    plan?: PlanId;
  }) => Promise<{ user: AuthUser; merchant: Merchant }>;
  logout: () => Promise<void>;
  setMerchant: (merchant: Merchant | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [merchant, setMerchant] = useState<Merchant | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    const token = getAuthToken();
    if (!token) {
      setUser(null);
      setMerchant(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.getMe();
      setUser(res.user);
      setMerchant(res.merchant);
      if (!res.user) {
        setAuthToken(null);
      }
    } catch {
      setUser(null);
      setMerchant(null);
      setAuthToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login(email, password);
    setAuthToken(res.token);
    setUser(res.user);
    setMerchant(res.merchant);
    return { user: res.user, merchant: res.merchant };
  }, []);

  const signup = useCallback(
    async (payload: {
      email: string;
      password: string;
      fullName: string;
      businessName: string;
      whatsappNumber?: string;
      category?: string;
      city?: string;
      plan?: PlanId;
    }) => {
      const res = await api.signup(payload);
      setAuthToken(res.token);
      setUser(res.user);
      setMerchant(res.merchant);
      return { user: res.user, merchant: res.merchant };
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      await api.logout();
      if (supabase) {
        await supabase.auth.signOut();
      }
    } catch {
      // ignore network error on logout
    }
    setAuthToken(null);
    setUser(null);
    setMerchant(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, merchant, loading, refresh, login, signup, logout, setMerchant }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}

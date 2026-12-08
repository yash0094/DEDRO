import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';

type Ctx = { session: Session | null; loading: boolean; userId: string | null; isGuest: boolean };
const AuthCtx = createContext<Ctx>({ session: null, loading: true, userId: null, isGuest: false });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <AuthCtx.Provider value={{ session, loading, userId: session?.user.id ?? null, isGuest: !!session?.user.is_anonymous }}>
      {children}
    </AuthCtx.Provider>
  );
}

export const useAuth = () => useContext(AuthCtx);

/** Current user id; screens behind the auth gate can rely on it. */
export function useUserId(): string {
  const { userId } = useAuth();
  return userId ?? '';
}

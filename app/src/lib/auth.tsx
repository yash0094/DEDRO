import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import './webPolish';

export type Profile = {
  id: string; full_name: string; username: string | null; headline: string; bio: string; location: string; website: string;
  linkedin: string; x_handle: string; skills: string[]; open_to: string[]; avatar_path: string | null; cover_path: string | null;
  role: 'user' | 'admin'; plan: 'free' | 'pro' | 'business'; created_at: string;
  account_type: 'user' | 'investor' | 'founder' | null; modes?: string[]; kyc_verified: boolean;
  terms_accepted_at: string | null; terms_version: string | null; adult_confirmed_at: string | null; show_investor_count: boolean; feed_personalise: boolean;
};
/** paused: null = normal, otherwise the reason an admin paused this account (may be empty). */
type Ctx = { session: Session | null; loading: boolean; uid: string; isGuest: boolean; paused: string | null; profile: Profile | null; refreshProfile: () => Promise<void> };
const AuthCtx = createContext<Ctx>({ session: null, loading: true, uid: '', isGuest: false, paused: null, profile: null, refreshProfile: async () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [paused, setPaused] = useState<string | null>(null);
  const uid = session?.user.id ?? '';

  const refreshProfile = useCallback(async () => {
    if (!uid) { setProfile(null); setPaused(null); return; }
    // Not there before database update 0011: then the reply is an error and nobody is paused.
    supabase.from('account_status').select('suspended_at,reason').eq('user_id', uid).maybeSingle().then(({ data }) => setPaused(data?.suspended_at ? String(data.reason ?? '') : null), () => setPaused(null));
    const { data } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    setProfile((data as Profile) ?? null);
  }, [uid]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);
  useEffect(() => { refreshProfile(); }, [refreshProfile]);

  return <AuthCtx.Provider value={{ session, loading, uid, isGuest: !!session?.user.is_anonymous, paused, profile, refreshProfile }}>{children}</AuthCtx.Provider>;
}
export const useAuth = () => useContext(AuthCtx);

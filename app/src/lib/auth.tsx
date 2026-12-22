import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { supabase } from './supabase';
import { warmTabs } from './warm';
import './webPolish';

export type Profile = {
  id: string; full_name: string; username: string | null; headline: string; bio: string; location: string; website: string;
  linkedin: string; x_handle: string; skills: string[]; open_to: string[]; avatar_path: string | null; cover_path: string | null;
  role: 'user' | 'moderator' | 'admin'; plan: 'free' | 'pro' | 'business'; created_at: string;
  account_type: 'user' | 'investor' | 'founder' | null; modes?: string[]; kyc_verified: boolean;
  terms_accepted_at: string | null; terms_version: string | null; adult_confirmed_at: string | null; show_investor_count: boolean; feed_personalise: boolean;
};
/** paused: null = normal, otherwise the reason an admin paused this account (may be empty). */
/** aal: how strong this sign-in is ('aal2' = the second sign-in step was done). adminLocked: an admin signed in with the password only (update 0016):
 *  the database gives no admin powers until the second step is done.
 * needsStep: this person has an authenticator app and has not typed its code yet (update 0018): the database refuses everything until then. */
type Ctx = { session: Session | null; loading: boolean; uid: string; isGuest: boolean; paused: string | null; profile: Profile | null; refreshProfile: () => Promise<void>; aal: 'aal1' | 'aal2' | null; adminLocked: boolean; needsStep: boolean };
const AuthCtx = createContext<Ctx>({ session: null, loading: true, uid: '', isGuest: false, paused: null, profile: null, refreshProfile: async () => {}, aal: null, adminLocked: false, needsStep: false });
/** The sign-in strength written inside the sign-in token (Supabase signs it; reading it here only decides what to show). */
export function aalOf(token?: string | null): 'aal1' | 'aal2' | null {
  try { const p = token?.split('.')[1]; if (!p) return null; const j = JSON.parse(globalThis.atob(p.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(p.length / 4) * 4, '='))); return j.aal === 'aal2' ? 'aal2' : 'aal1'; } catch { return null; }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [paused, setPaused] = useState<string | null>(null);
  const uid = session?.user.id ?? '';
  const aal = aalOf(session?.access_token);
  const [blocked, setBlocked] = useState(false);   // the server said "second step needed" (the app was added on another device)
  const needsStep = !!session && !session.user.is_anonymous && aal !== 'aal2' && (blocked || !!session.user.factors?.some((f) => f.status === 'verified'));

  const refreshProfile = useCallback(async () => {
    if (!uid) { setProfile(null); setPaused(null); return; }
    // Not there before database update 0011: then the reply is an error and nobody is paused.
    supabase.from('account_status').select('suspended_at,reason').eq('user_id', uid).maybeSingle().then(({ data }) => setPaused(data?.suspended_at ? String(data.reason ?? '') : null), () => setPaused(null));
    const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    setBlocked(!!error && /second_step_needed/.test(error.message));
    setProfile((data as Profile) ?? null);
  }, [uid]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setLoading(false); });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => sub.subscription.unsubscribe();
  }, []);
  useEffect(() => { refreshProfile(); }, [refreshProfile, aal]);   // again once the code is typed
  useEffect(() => { if (profile) warmTabs(); }, [profile]);
  // Monitoring (update 0016): once per sign-in, how long the server takes to answer. The database keeps at most one per 10 minutes per person.
  useEffect(() => {
    if (!uid || session?.user.is_anonymous || needsStep) return;   // a refused request is not an outage
    const t = setTimeout(async () => { const t0 = Date.now(); const { error } = await supabase.rpc('status_ping'); if (error && /function|schema cache|404/i.test(error.message)) return; supabase.rpc('record_status_check', { p_component: 'api', p_ok: !error, p_ms: Date.now() - t0 }).then(() => {}, () => {}); }, 4000);
    return () => clearTimeout(t);
  }, [uid, needsStep]); // eslint-disable-line react-hooks/exhaustive-deps
  // Before update 0016 (no such function) and when the SQL editor switched it off, the second step is not required.
  const [stepRequired, setStepRequired] = useState(false);
  useEffect(() => { if (profile?.role !== 'admin') { setStepRequired(false); return; } supabase.rpc('my_second_step').then(({ data, error }) => setStepRequired(!error && !!(data as { required?: boolean } | null)?.required), () => setStepRequired(false)); }, [profile?.role, aal]);
  const adminLocked = profile?.role === 'admin' && stepRequired && aal !== 'aal2';

  return <AuthCtx.Provider value={{ session, loading, uid, isGuest: !!session?.user.is_anonymous, paused, profile, refreshProfile, aal, adminLocked, needsStep }}>{children}</AuthCtx.Provider>;
}
export const useAuth = () => useContext(AuthCtx);

/** Google sign-in for the phone app: opens Google in a secure browser tab and brings the sign-in back to DEDRO. */
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { tokensFromUrl } from './oauthLink';
import { supabase } from './supabase';

export const NATIVE_REDIRECT = Linking.createURL('auth-callback');   // dedro://auth-callback in the built app

/** Uses the sign-in in a dedro://auth-callback link. Returns an error text, or null when signed in or nothing to do. */
export async function finishFromUrl(url: string | null | undefined): Promise<string | null> {
  const t = tokensFromUrl(url);
  if (!t) return null;
  if ('error' in t) return t.error;
  const { error } = await supabase.auth.setSession(t);
  return error ? error.message : null;
}

/** Returns an error text, 'cancelled', or null when signed in. */
export async function googleSignInNative(): Promise<string | null> {
  const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: NATIVE_REDIRECT, skipBrowserRedirect: true } });
  if (error) return error.message;
  if (!data?.url) return 'Google sign-in could not start.';
  const res = await WebBrowser.openAuthSessionAsync(data.url, NATIVE_REDIRECT);
  if (res.type !== 'success') return 'cancelled';
  return (await finishFromUrl(res.url)) ?? null;
}

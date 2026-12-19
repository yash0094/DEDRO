import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

// Public values only (they ship to every browser). Security comes from Row Level Security in supabase/schema.sql.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
if (!url || !anonKey) throw new Error('DEDRO is not configured: set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.');

export const supabase = createClient(url, anonKey, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: Platform.OS === 'web' },
});

AppState.addEventListener('change', (s) => (s === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh()));

export const mediaUrl = (path?: string | null) => (path ? supabase.storage.from('public-media').getPublicUrl(path).data.publicUrl : undefined);

/** Turns a database error or a function's error code into a sentence a person understands. */
const CODES: Record<string, string> = {
  sign_in_required: 'Please sign in with an email or Google account (guests can only look around).',
  bad_amount: 'Enter a whole rupee amount within the limit.', bad_name: 'Enter your full name.',
  no_wallet: 'Open your demo wallet first.', receiver_no_wallet: 'That person has not opened a wallet yet.',
  frozen: 'This wallet is frozen. Contact support.', not_enough: 'Not enough balance.',
  month_limit: 'Monthly add limit reached (₹5,00,000).', day_limit: 'Daily send limit reached (₹2,00,000).',
  balance_limit: 'The wallet can hold up to ₹25,00,000.', receiver_full: 'That wallet is full.',
  user_not_found: 'No one has that username.', not_yourself: 'You cannot send money to yourself.',
  job_closed: 'This role is no longer open.', not_connected: 'You can only message your connections.',
  event_full: 'This event is full.', event_over: 'This event has already started.',
  bad_plan: 'Unknown plan.', rate_limited: 'You are doing that too fast. Please wait a while and try again.', 'not allowed': 'You are not allowed to do that.',
};
export function errorText(e: unknown): string {
  const raw = typeof e === 'string' ? e : e && typeof e === 'object' && 'message' in e ? String((e as { message: string }).message) : '';
  if (CODES[raw]) return CODES[raw];
  if (/duplicate key/.test(raw)) return 'You have already done that.';
  if (/row-level security|permission denied/.test(raw)) return 'You are not allowed to do that. If you are a guest, sign in with email or Google first.';
  if (/violates check constraint/.test(raw)) return 'Please check what you typed: something is too long, empty or in the wrong format.';
  return raw || 'Something went wrong. Please try again.';
}
/** For functions that answer 'ok' or an error code. */
export async function rpcOk(fn: string, args?: Record<string, unknown>): Promise<string | null> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) return errorText(error);
  return data === 'ok' ? null : errorText(String(data));
}

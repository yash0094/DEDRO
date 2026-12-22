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

/** Picture address. Paths that start with "site/" are drawings that ship with the website itself (used by test accounts); everything else is an upload. */
export const mediaUrl = (path?: string | null) => (path?.startsWith('site/') && !path.includes('..') ? `${Platform.OS === 'web' ? '' : 'https://dedro.onrender.com'}/${path}` : path ? supabase.storage.from('public-media').getPublicUrl(path).data.publicUrl : undefined);

/** Turns a database error or a function's error code into a sentence a person understands. */
const CODES: Record<string, string> = {
  sign_in_required: 'Please sign in with an email or Google account (guests can only look around).',
  bad_amount: 'Enter a whole rupee amount within the limit.', bad_name: 'Enter your full name.',
  no_wallet: 'Open your demo wallet first.', receiver_no_wallet: 'That person has not opened a wallet yet.',
  frozen: 'This wallet is frozen. Contact support.', not_enough: 'Not enough balance.',
  month_limit: 'Monthly add limit reached (₹5,00,000).', day_limit: 'Daily send limit reached (₹2,00,000).',
  balance_limit: 'The wallet can hold up to ₹25,00,000.', receiver_full: 'That wallet is full.',
  user_not_found: 'No one has that username.', not_yourself: 'You cannot send money to yourself.',
  job_closed: 'This role is no longer open.', bad_resume: 'That resume could not be attached. Choose the file again.', not_connected: 'You can only message your connections.',
  event_full: 'This event is full.', event_over: 'This event has already started.',
  already_booked: 'You already have a ticket for this event.', own_event: 'You are hosting this event, so you do not need a ticket.', not_found: 'That could not be found.',
  use_book_event: 'Please book from the event page.', cannot_refund_tickets: 'Tickets were sold, and the refunds could not be paid from your wallet. Add demo money and try again.',
  own_campaign: 'You cannot pledge to your own round.', round_closed: 'This round is closed.', round_full: 'This round has already reached its target.', already_pledged: 'You have already pledged to this round.',
  use_close_campaign: 'Close the round with the Close round button.', round_has_pledges: 'Money is already held in this round, so the target cannot change.',
  not_hired: 'You can only pay someone after you mark them as hired.', pay_limit: 'You have reached the pay limit for this person (₹5,00,000).',
  bad_plan: 'Unknown plan.', same_plan: 'You already have this plan.', renew_later: 'You can renew in the last week of your plan.',
  company_not_approved: 'Your company must be approved before you can open a round.', bad_image: 'Photos must be your own uploads. Please choose the photo again.',
  bi_not_verified: 'This needs better evidence first: its sources are missing, disagree or are out of date.', bi_no_location: 'Its link to Bengaluru is not confirmed yet. Correct the company first.', bi_company_not_approved: 'Approve the post with the Approve button, so its company is checked too.',
  money_paused: 'Demo money is paused by DEDRO for now. Nothing was taken. Please try again later.',
  own_role: 'You cannot change your own account here. Ask another admin.', no_change: 'That is already the case.', is_admin: 'Remove the admin role first, then pause the account.',
  cannot_be_admin: 'Guests, test members and paused accounts cannot be admins.', not_a_member: 'That person has not joined this community.', already_owner: 'The owner already moderates this community.',
  use_review: 'A round goes live after DEDRO has read it. Use Send for review.', round_locked: 'This round is being read or already public, so its text cannot change. Take it back first.', round_incomplete: 'Fill in the summary, what the money is for, who pays you and what could go wrong (at least 20 letters each).',
  round_date: 'Choose a closing date at least 3 days from now.', round_documents: 'One of the papers is not in this company\'s documents any more. Untick it and try again.', already_sent: 'This round was already sent.', already_decided: 'Someone already decided on this round. Open the page again to see it.',
  checks_open: 'Tick all six checks first.', own_round: 'This is your own company. Another admin must review it.', round_not_reviewed: 'This round is not open yet.',
  bad_audience: 'Switch on that mode in your profile first.', no_year_price: 'There is no yearly price for this plan yet.', already_cancelled: 'This plan is already set to end.', bad_limits: 'A bigger plan can never have a smaller limit.', not_in_production: 'This practice button is switched off on the real site.',
  // Chats and communities (database update 0017)
  file_missing: 'The file did not finish uploading. Choose it again.', admins_only: 'Only the group admins can post here.', pick_people: 'Choose at least one connection for the group.',
  too_many_people: 'A group can have up to 256 people.', use_leave: 'To go yourself, use Leave group.', poll_incomplete: 'Write a question (at least 3 letters) and 2 to 10 answers.',
  poll_date: 'Choose a closing time at least 5 minutes from now.', poll_closed: 'This poll has closed.', one_answer: 'This poll takes one answer.',
  // Update 0016: complaints, second sign-in step
  complaint_incomplete: 'Write a short title (at least 5 letters) and what happened (at least 20 letters).', escalate_later: 'You can escalate once DEDRO has answered, or when the time to resolve it has passed.',
  complaint_closed: 'This complaint is closed. Make a new one if something else happened.', bad_email: 'That e-mail address does not look right.', too_many_codes: 'Too many wrong codes. Try again in 15 minutes.',
  invalid: 'That value is not valid.', own_wallet: 'You cannot reset your own wallet.', reason_required: 'Write a short reason (at least 3 letters).', rate_limited: 'You are doing that too fast. Please wait a while and try again.', 'not allowed': 'You are not allowed to do that.',
};
const LIMITED: Record<string, string> = { events_open: 'coming events', communities: 'communities', deals: 'deals in your deal flow', portfolios: 'portfolios', watchlist: 'watched companies', research_notes: 'research notes', companies: 'companies', team_members: 'team members', open_roles: 'open roles', open_rounds: 'rounds at the same time', group_chats: 'group chats' };
/** Set while DEDRO is in maintenance, so a refused save says why. */
export const site = { working: false };
export function errorText(e: unknown): string {
  const raw = typeof e === 'string' ? e : e && typeof e === 'object' && 'message' in e ? String((e as { message: string }).message) : '';
  if (site.working && (raw === 'sign_in_required' || /row-level security|permission denied/.test(raw))) return 'DEDRO is being worked on, so nothing can be saved right now. Please try again a little later.';
  if (CODES[raw]) return CODES[raw];
  const lim = /plan_limit:([a-z_]+):(\d+)/.exec(raw);
  if (lim) return `Your plan allows ${lim[2]} ${LIMITED[lim[1]] ?? 'of these'}. Remove one, or see Membership for more.`;
  if (/rate limit|too many requests|over_request_rate_limit|over_email_send_rate_limit|429/i.test(raw)) return 'Too many people are signing in right now, or you tried too many times. Please wait a minute and try again.';
  if (/failed to fetch|network request failed|networkerror|load failed|timed out|timeout/i.test(raw)) return 'No connection. Check your internet and try again.';
  if (/duplicate key/.test(raw)) return 'You have already done that.';
  if (/row-level security|permission denied/.test(raw)) return 'You are not allowed to do that. If you are a guest, sign in with email or Google first.';
  if (/violates check constraint/.test(raw)) return 'Please check what you typed: something is too long, empty or in the wrong format.';
  if (/invalid input syntax for type uuid/.test(raw)) return 'This link is not right, or the page was removed.';
  return raw || 'Something went wrong. Please try again.';
}
/** For functions that answer 'ok' or an error code. */
export async function rpcOk(fn: string, args?: Record<string, unknown>): Promise<string | null> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) return errorText(error);
  return data === 'ok' ? null : errorText(String(data));
}

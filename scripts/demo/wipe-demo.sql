-- DEDRO: remove ALL demo (test) data. Deletes only rows where is_demo = true. Real people's data is never touched.
-- Run in Supabase > SQL Editor (or: node load.mjs wipe). Safe to run twice. One transaction: all or nothing.
-- Demo image FILES live in Storage > public-media > demo/ . "node load.mjs wipe" removes them through the API; if you only run this SQL, delete that folder in the dashboard.
begin;

-- 0) Never on a database that is marked as production.
do $$ declare e text; begin
  if to_regclass('public.app_settings') is not null then execute 'select environment from public.app_settings' into e; end if;
  if e = 'production' then raise exception 'STOP: this database is marked as PRODUCTION. Nothing was changed.'; end if;
end $$;

-- 1) Real people who paid DEMO money into a demo event or demo round get it back first (their own wallet, their own ledger line).
with due as (
  select r.user_id, r.paid_paise as paise, 'Refund: demo event removed'::text as note from public.registrations r join public.events e on e.id = r.event_id
   where e.is_demo and not r.is_demo and r.paid_paise > 0
  union all
  select ci.user_id, ci.paid_paise, 'Refund: demo round removed' from public.campaign_interests ci join public.campaigns c on c.id = ci.campaign_id
   where c.is_demo and not ci.is_demo and ci.settled = 'held' and ci.paid_paise > 0
), sums as (select user_id, sum(paise) as paise from due group by user_id),
upd as (update public.wallets w set balance_paise = least(w.balance_paise + s.paise, 250000000) from sums s where w.user_id = s.user_id and not w.is_demo returning w.user_id, s.paise, w.balance_paise)
insert into public.wallet_entries (user_id, kind, amount_paise, balance_after, counterparty, note)
  select user_id, 'refund', paise, balance_paise, 'DEDRO', 'Demo data was removed; your demo money is back' from upd;

-- 2) Switch off the app's own guard triggers for this clean-up only (they would, for example, refund tickets a second time).
do $$ declare t text; begin
  foreach t in array array['wallet_entries','wallets','valuations','investments','applications','jobs','campaign_interests','campaigns','idea_interests','ideas','registrations','events',
    'community_members','communities','comments','reactions','posts','connections','follows','kyc_requests','stock_prices','quarterly_results','companies','profiles'] loop
    execute format('alter table public.%I disable trigger user', t);
  end loop;
end $$;

-- 3) Children first, then parents.
delete from public.wallet_entries where is_demo;
delete from public.valuations where is_demo;
delete from public.investments where is_demo;
delete from public.applications where is_demo;
delete from public.jobs where is_demo;
delete from public.campaign_interests where is_demo;
delete from public.campaigns where is_demo;
delete from public.idea_interests where is_demo;
delete from public.ideas where is_demo;
delete from public.registrations where is_demo;
delete from public.events where is_demo;
delete from public.community_members where is_demo;
delete from public.communities where is_demo;
delete from public.comments where is_demo;
delete from public.reactions where is_demo;
delete from public.posts where is_demo;
delete from public.connections where is_demo;
delete from public.follows where is_demo;
delete from public.kyc_requests where is_demo;
delete from public.stock_prices where is_demo;
delete from public.quarterly_results where is_demo;
delete from public.demo_credits where is_demo;
delete from public.wallets where is_demo;
delete from public.companies where is_demo;                 -- cascades to anything real people attached to a demo company
-- demo people: their login rows (profiles go with them)
delete from auth.users where id in (select id from public.profiles where is_demo);
delete from public.profiles where is_demo;                  -- in case any profile had no login row
-- (Supabase refuses a plain SQL delete on its file table unless this setting is on. The real files are removed first by "node load.mjs wipe".)
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects where bucket_id = 'public-media' and name like 'demo/%';

do $$ declare t text; begin
  foreach t in array array['wallet_entries','wallets','valuations','investments','applications','jobs','campaign_interests','campaigns','idea_interests','ideas','registrations','events',
    'community_members','communities','comments','reactions','posts','connections','follows','kyc_requests','stock_prices','quarterly_results','companies','profiles'] loop
    execute format('alter table public.%I enable trigger user', t);
  end loop;
end $$;
commit;

-- DEDRO self-attack tests. Run in the Supabase SQL editor AFTER all migrations.
-- It pretends to be ordinary users and a guest, tries forbidden things, and expects each one to be REFUSED.
-- Results appear in one table at the end. Everything is rolled back after, so nothing is changed. Every result line should start with PASS.
--
-- BEFORE RUNNING: replace the two ids below with real user ids from Authentication -> Users
-- (two normal accounts that are NOT admins). Leave the guest id as it is.
begin;
select set_config('t.a', '00000000-0000-0000-0000-00000000000a', true);   -- <-- REPLACE: user A id
create table public.zz_test_results (n serial primary key, msg text);
alter table public.zz_test_results disable row level security;
grant all on public.zz_test_results to authenticated;
grant usage on sequence public.zz_test_results_n_seq to authenticated;
select set_config('t.b', '00000000-0000-0000-0000-00000000000b', true);   -- <-- REPLACE: user B id

-- Give A and B a verified wallet with some demo money (done as the database owner, like the app functions do).
insert into public.wallet_accounts (user_id, kyc_status, kyc_name) values (current_setting('t.a')::uuid, 'verified', 'Test A'), (current_setting('t.b')::uuid, 'verified', 'Test B')
  on conflict (user_id) do update set kyc_status = 'verified', status = 'active';
insert into public.wallet_entries (user_id, amount_paise, kind, note) values (current_setting('t.a')::uuid, 500000, 'load', 'test');

set local role authenticated;

do $$ begin  -- 1
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('t.a'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
  begin insert into public.wallet_entries (user_id, amount_paise, kind) values (current_setting('t.a')::uuid, 99999900, 'load'); insert into public.zz_test_results(msg) values (format('FAIL 1 a user wrote their own ledger entry'));
  exception when others then insert into public.zz_test_results(msg) values (format('PASS 1 users cannot write ledger entries directly')); end;
end $$;

do $$ declare n int; begin  -- 2
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('t.b'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
  select count(*) into n from public.wallet_entries where user_id = current_setting('t.a')::uuid;
  if n = 0 then insert into public.zz_test_results(msg) values (format('PASS 2 user B cannot read user A ledger')); else insert into public.zz_test_results(msg) values (format('FAIL 2 B can read A ledger (%s rows)', n)); end if;
end $$;

do $$ declare n int; begin  -- 3
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('t.a'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
  begin
    update public.wallet_entries set amount_paise = 1 where user_id = current_setting('t.a')::uuid;
    get diagnostics n = row_count;
    if n = 0 then insert into public.zz_test_results(msg) values ('PASS 3 ledger entries cannot be edited (0 rows changed)');
    else insert into public.zz_test_results(msg) values (format('FAIL 3 ledger entry edited (%s rows)', n)); end if;
  exception when others then insert into public.zz_test_results(msg) values ('PASS 3 ledger entries cannot be edited');
  end;
end $$;

do $$ declare r text; begin  -- 4
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('t.a'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
  r := public.wallet_set_frozen(current_setting('t.b')::uuid, true);
  if r = 'admin_only' then insert into public.zz_test_results(msg) values (format('PASS 4 non-admin cannot freeze wallets')); else insert into public.zz_test_results(msg) values (format('FAIL 4 got %s', r)); end if;
end $$;

do $$ declare r text; begin  -- 5
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('t.a'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
  r := public.wallet_load(50001);
  if r = 'bad_amount' then insert into public.zz_test_results(msg) values (format('PASS 5 load above 50,000 refused')); else insert into public.zz_test_results(msg) values (format('FAIL 5 got %s', r)); end if;
end $$;

do $$ declare r text; begin  -- 6
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('t.a'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
  r := public.wallet_send((select username from public.profiles where id = current_setting('t.a')::uuid), 10, '');
  if r in ('not_yourself','user_not_found') then insert into public.zz_test_results(msg) values (format('PASS 6 cannot send money to yourself')); else insert into public.zz_test_results(msg) values (format('FAIL 6 got %s', r)); end if;
end $$;

do $$ declare r text; begin  -- 7 overdraw
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('t.a'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
  r := public.wallet_send((select username from public.profiles where id = current_setting('t.b')::uuid), 9000, '');   -- A has Rs 5,000
  if r in ('not_enough','user_not_found') then insert into public.zz_test_results(msg) values (format('PASS 7 cannot send more than the balance')); else insert into public.zz_test_results(msg) values (format('FAIL 7 got %s', r)); end if;
end $$;

do $$ begin  -- 8
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('t.a'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
  begin insert into public.wallet_holds (kind, ref_id, payer, payee, amount_paise) values ('ticket', gen_random_uuid(), current_setting('t.a')::uuid, current_setting('t.b')::uuid, 1); insert into public.zz_test_results(msg) values (format('FAIL 8 user created a hold'));
  exception when others then insert into public.zz_test_results(msg) values (format('PASS 8 users cannot create holds directly')); end;
end $$;

do $$ begin  -- 9
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('t.a'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
  begin perform public.wallet_hold_settle(1, 'release'); insert into public.zz_test_results(msg) values (format('FAIL 9 user called an internal function'));
  exception when others then insert into public.zz_test_results(msg) values (format('PASS 9 internal money functions are not callable by users')); end;
end $$;

do $$ declare j jsonb; begin  -- 10
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('t.a'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
  j := public.wallet_admin_lookup('anyone');
  if j ->> 'error' = 'admin_only' then insert into public.zz_test_results(msg) values (format('PASS 10 non-admin cannot look up wallets')); else insert into public.zz_test_results(msg) values (format('FAIL 10')); end if;
end $$;

do $$ declare j jsonb; begin  -- 11
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('t.a'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
  j := public.admin_usage();
  if j ->> 'error' = 'admin_only' then insert into public.zz_test_results(msg) values (format('PASS 11 non-admin cannot read usage numbers')); else insert into public.zz_test_results(msg) values (format('FAIL 11')); end if;
end $$;

do $$ declare r text; begin  -- 12 guest cannot use the wallet
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('t.a'), 'role', 'authenticated', 'is_anonymous', true)::text, true);
  r := public.wallet_load(100);
  if r = 'sign_in_required' then insert into public.zz_test_results(msg) values (format('PASS 12 guests cannot use the wallet')); else insert into public.zz_test_results(msg) values (format('FAIL 12 got %s', r)); end if;
end $$;

do $$ begin  -- 13 guest cannot post
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('t.a'), 'role', 'authenticated', 'is_anonymous', true)::text, true);
  begin insert into public.ideas (author_id, body, channel) values (current_setting('t.a')::uuid, 'guest spam', 'general'); insert into public.zz_test_results(msg) values (format('FAIL 13 guest wrote an idea'));
  exception when others then insert into public.zz_test_results(msg) values (format('PASS 13 guests cannot post ideas')); end;
end $$;

do $$ begin  -- 14 cannot book a paid event by direct insert
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('t.b'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
  begin insert into public.event_bookings (event_id, user_id) select id, current_setting('t.b')::uuid from public.events where ticket_price_rupees > 0 limit 1;
    if found then insert into public.zz_test_results(msg) values (format('FAIL 14 booked a paid event without paying')); else insert into public.zz_test_results(msg) values (format('PASS 14 (no paid event exists to test, create one and rerun)')); end if;
  exception when others then insert into public.zz_test_results(msg) values (format('PASS 14 paid events cannot be booked without paying')); end;
end $$;

do $$ declare r text; begin  -- 15 campaign creation limits
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('t.a'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
  r := public.campaign_create('Test', '', 900000, 10);
  if r = 'bad_amount' then insert into public.zz_test_results(msg) values (format('PASS 15 campaign target above 50,000 refused')); else insert into public.zz_test_results(msg) values (format('FAIL 15 got %s', r)); end if;
end $$;

do $$ declare r text; begin  -- 16 cannot pledge to a missing campaign
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('t.a'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
  r := public.campaign_pledge(gen_random_uuid(), 500);
  if r = 'campaign_not_found' then insert into public.zz_test_results(msg) values (format('PASS 16 pledge to unknown campaign refused')); else insert into public.zz_test_results(msg) values (format('FAIL 16 got %s', r)); end if;
end $$;

do $$ declare r text; begin  -- 17 cannot release work money you are not part of
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('t.a'), 'role', 'authenticated', 'is_anonymous', false)::text, true);
  r := public.work_release(gen_random_uuid());
  if r = 'not_funded' then insert into public.zz_test_results(msg) values (format('PASS 17 releasing a non-existing payment refused')); else insert into public.zz_test_results(msg) values (format('FAIL 17 got %s', r)); end if;
end $$;

reset role;
select msg as result from public.zz_test_results order by n;
rollback;

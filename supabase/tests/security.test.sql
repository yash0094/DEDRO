-- Run with: supabase test db   (needs a local stack: supabase start)
-- Checks the rules that protect real users. Rolled back at the end.
begin;
create extension if not exists pgtap;
select plan(8);

-- Two users
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@test.dev'),
  ('00000000-0000-0000-0000-00000000000b', 'b@test.dev');

-- Act as user A
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);

select throws_ok(
  $$ update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-00000000000a' $$,
  'Only an admin can change role or premium status', 'user cannot make themselves admin');

select throws_ok(
  $$ update public.profiles set is_premium = true where id = '00000000-0000-0000-0000-00000000000a' $$,
  'Only an admin can change role or premium status', 'user cannot grant themselves premium');

insert into public.companies (id, owner_id, name, verified, status)
values ('00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', 'Acme', true, 'approved');
select is((select verified from public.companies where id = '00000000-0000-0000-0000-0000000000c1'), false,
  'self-registered company is never verified');
select is((select status from public.companies where id = '00000000-0000-0000-0000-0000000000c1'), 'pending',
  'self-registered company starts pending');

select throws_ok(
  $$ insert into public.companies (owner_id, name) values ('00000000-0000-0000-0000-00000000000b', 'Not mine') $$,
  '42501', null, 'cannot register a company for someone else');

insert into public.investments (company_id, amount_invested, invested_on)
values ('00000000-0000-0000-0000-0000000000c1', 1000, current_date);

-- Act as user B
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);

select is((select count(*) from public.investments)::int, 0, 'B cannot read A''s investments');
select is((select count(*) from public.companies)::int, 0, 'B cannot see a pending company');
select is((select count(*) from public.notifications)::int, 0, 'B cannot read anyone else''s notifications');

select * from finish();
rollback;

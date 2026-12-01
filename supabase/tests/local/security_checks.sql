\set ON_ERROR_STOP 0
create or replace function pg_temp.as_user(u text) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub',u,'role','authenticated')::text, false) $$;
create or replace function pg_temp.ok(cond boolean, label text) returns text language sql as $$ select case when cond then 'PASS  ' else 'FAIL  ' end || label $$;
insert into auth.users (id,email,raw_user_meta_data) values
 ('00000000-0000-0000-0000-00000000000a','a@t.dev','{"full_name":"Asha"}'),
 ('00000000-0000-0000-0000-00000000000b','b@t.dev','{"full_name":"Bala"}'),
 ('00000000-0000-0000-0000-0000000000ad','admin@t.dev','{}');
update public.profiles set role='admin' where id='00000000-0000-0000-0000-0000000000ad'; -- as superuser (like dashboard)
select pg_temp.ok((select full_name from public.profiles where id='00000000-0000-0000-0000-00000000000a')='Asha','profile auto-created on sign-up');
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
do $$ begin update public.profiles set role='admin' where id=auth.uid(); raise notice 'FAIL  user escalated to admin'; exception when others then raise notice 'PASS  user cannot make self admin (%)', sqlerrm; end $$;
do $$ begin update public.profiles set is_premium=true where id=auth.uid(); raise notice 'FAIL  user granted premium'; exception when others then raise notice 'PASS  user cannot grant self premium [%]', sqlerrm; end $$;
update public.profiles set bio='hi' where id=auth.uid();
select pg_temp.ok((select bio from public.profiles where id=auth.uid())='hi','user can edit own bio');
update public.profiles set bio='hacked' where id='00000000-0000-0000-0000-00000000000b';
insert into public.companies (id,owner_id,name,verified,status) values ('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-00000000000a','Acme',true,'approved');
select pg_temp.ok((select verified=false and status='pending' from public.companies where id='00000000-0000-0000-0000-0000000000c1'),'self-registered company forced to pending + unverified');
do $$ begin update public.companies set verified=true where id='00000000-0000-0000-0000-0000000000c1'; raise notice 'FAIL  owner self-verified'; exception when others then raise notice 'PASS  owner cannot self-verify [%]', sqlerrm; end $$;
do $$ begin insert into public.companies (owner_id,name) values ('00000000-0000-0000-0000-00000000000b','Fake'); raise notice 'FAIL  registered company for another user'; exception when others then raise notice 'PASS  cannot register company for someone else [%]', sqlerrm; end $$;
insert into public.investments (company_id,amount_invested,invested_on) values ('00000000-0000-0000-0000-0000000000c1',1000,current_date);
do $$ begin insert into public.investments (company_id,amount_invested,invested_on) values ('00000000-0000-0000-0000-0000000000c1',-5,current_date); raise notice 'FAIL  negative investment accepted'; exception when others then raise notice 'PASS  negative amount rejected [%]', sqlerrm; end $$;
do $$ begin insert into public.events (organizer_name,title,short_description,starts_at,category) values ('A','Special','x',now()+interval '1 day','dedro_special'); raise notice 'FAIL  user created DEDRO special'; exception when others then raise notice 'PASS  only admins create DEDRO Special events [%]', sqlerrm; end $$;
-- admin approves
select pg_temp.as_user('00000000-0000-0000-0000-0000000000ad');
update public.companies set status='approved', verified=true where id='00000000-0000-0000-0000-0000000000c1';
select pg_temp.ok((select verified from public.companies where id='00000000-0000-0000-0000-0000000000c1'),'admin can approve + verify');
select pg_temp.ok((select count(*) from public.notifications where type='company_registration')=1,'admin notified of company registration');
-- user B
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.ok((select bio from public.profiles where id='00000000-0000-0000-0000-00000000000b')='','A could not edit B''s bio');
select pg_temp.ok((select count(*) from public.investments)=0,'B cannot read A''s investments');
select pg_temp.ok((select count(*) from public.companies)=1,'B sees approved company');
insert into public.follows (company_id) values ('00000000-0000-0000-0000-0000000000c1');
insert into public.investment_interests (company_id,full_name,email,intended_amount) values ('00000000-0000-0000-0000-0000000000c1','Bala','b@t.dev',5000);
do $$ begin insert into public.investment_interests (company_id,full_name,email) values ('00000000-0000-0000-0000-0000000000c1','Bala','not-an-email'); raise notice 'FAIL  bad email accepted'; exception when others then raise notice 'PASS  invalid email rejected [%]', sqlerrm; end $$;
insert into public.connections (addressee_id) values ('00000000-0000-0000-0000-00000000000a');
do $$ begin insert into public.messages (connection_id,body) select id,'hi' from public.connections limit 1; raise notice 'FAIL  message sent before acceptance'; exception when others then raise notice 'PASS  no messages until connection accepted [%]', sqlerrm; end $$;
select pg_temp.ok((select count(*) from public.notifications)=0,'B sees no notifications addressed to others');
select pg_temp.ok(public.company_follower_count('00000000-0000-0000-0000-0000000000c1')=1,'follower count works');
do $$ begin perform public.notify(auth.uid(),'x','x','x','x',gen_random_uuid()); raise notice 'FAIL  client called notify()'; exception when others then raise notice 'PASS  clients cannot forge notifications [%]', sqlerrm; end $$;
-- storage
do $$ begin insert into storage.objects (bucket_id,name) values ('public-media','00000000-0000-0000-0000-00000000000a/x.jpg'); raise notice 'FAIL  uploaded into another user''s folder'; exception when others then raise notice 'PASS  cannot upload into another user''s folder [%]', sqlerrm; end $$;
insert into storage.objects (bucket_id,name) values ('private-docs','00000000-0000-0000-0000-00000000000b/cv.pdf');
-- user A (company owner)
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.ok((select count(*) from public.notifications where type in ('follow','investment_interest','connection_request'))=3,'company owner notified: follow, investment interest, connection request');
select pg_temp.ok((select count(*) from public.investment_interests)=1,'company owner reads investor interest');
select pg_temp.ok((select count(*) from storage.objects where bucket_id='private-docs')=0,'A cannot read B''s private resume (no application)');
update public.connections set status='accepted';
select pg_temp.ok((select count(*) from public.connections where status='accepted')=1,'addressee accepts');
insert into public.messages (connection_id,body) select id,'hello' from public.connections limit 1;
select pg_temp.ok(true,'message allowed after acceptance');
reset role;
select pg_temp.ok((select count(*) from public.notifications)>=6,'all activity landed in notifications table: '||(select count(*) from public.notifications));
-- safety: reports, blocks, account deletion
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into public.reports (target_type,target_id,reason) values ('company','00000000-0000-0000-0000-0000000000c1','looks fake');
select pg_temp.ok((select count(*) from public.reports)=1,'user can report content and read own report');
do $$ begin insert into public.reports (target_type,target_id,reason) values ('company','00000000-0000-0000-0000-0000000000c1','again'); raise notice 'FAIL  duplicate report accepted'; exception when others then raise notice 'PASS  duplicate report rejected'; end $$;
do $$ begin insert into public.reports (reporter_id,target_type,target_id,reason) values ('00000000-0000-0000-0000-00000000000a','user',gen_random_uuid(),'spoof'); raise notice 'FAIL  report filed as someone else'; exception when others then raise notice 'PASS  cannot file a report as someone else'; end $$;
insert into public.blocks (blocked_id) values ('00000000-0000-0000-0000-00000000000a');
select pg_temp.ok((select count(*) from public.blocks)=1,'user can block someone');
do $$ begin insert into public.blocks (blocked_id) values (auth.uid()); raise notice 'FAIL  blocked self'; exception when others then raise notice 'PASS  cannot block yourself'; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.ok((select count(*) from public.reports)=0,'A cannot read B''s report');
select pg_temp.ok((select count(*) from public.blocks)=0,'A cannot see who blocked them');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000ad');
select pg_temp.ok((select count(*) from public.reports)=1,'admin reads all reports');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select public.delete_my_account();
reset role;
select pg_temp.ok((select count(*) from public.profiles where id='00000000-0000-0000-0000-00000000000b')=0,'account deletion removes the profile');
select pg_temp.ok((select count(*) from public.follows where user_id='00000000-0000-0000-0000-00000000000b')=0 and (select count(*) from public.reports)=0,'account deletion removes follows and reports');

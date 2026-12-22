-- =============================================================================
-- Migration 0014: testing_fixes
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0013') then
    raise exception 'Run the earlier migrations first: this database is not at 0013 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0014') then
    raise exception 'Migration 0014 was already applied. Nothing was changed.';
  end if;
end $$;

-- Gaps found by the test with 50 accounts.

-- 1) A company must be approved before it opens a funding round. (Before: the round was stored but hidden, and went live by itself on approval.)
create function public.guard_campaign_new() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_trusted() and not exists (select 1 from public.companies where id = new.company_id and status = 'approved') then raise exception 'company_not_approved'; end if;
  return new;
end $$;
create trigger campaigns_new before insert on public.campaigns for each row execute function public.guard_campaign_new();

-- 2) Photos in a post must be your own uploads.
create function public.guard_post_images() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_trusted() and (tg_op = 'INSERT' or new.image_paths is distinct from old.image_paths)
     and exists (select 1 from unnest(new.image_paths) x where split_part(x, '/', 1) is distinct from new.author_id::text or x ~ '\.\.' or char_length(x) > 300) then raise exception 'bad_image'; end if;
  return new;
end $$;
create trigger posts_images before insert or update on public.posts for each row execute function public.guard_post_images();

-- 3) When a post is deleted, its photos are deleted too. (Before: only its video and cover were.)
create or replace function public.post_files_gone() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.video_path is not null then insert into public.file_cleanup (bucket, path, owner_id) values ('motion-media', old.video_path, old.author_id) on conflict (path) do nothing; end if;
  if old.cover_path is not null then insert into public.file_cleanup (bucket, path, owner_id) values ('public-media', old.cover_path, old.author_id) on conflict (path) do nothing; end if;
  insert into public.file_cleanup (bucket, path, owner_id) select distinct 'public-media', x, old.author_id from unnest(old.image_paths) x where split_part(x, '/', 1) = old.author_id::text on conflict (path) do nothing;
  return old;
end $$;

-- 4) People are told when something happens to them. (Before: no message for comments, replies, reactions, new followers, chats, a cancelled event or a closed round.)
-- One helper: never to yourself, never between people who blocked each other, and not a second time while the first one is still unread.
create function public.tell(p_to uuid, p_from uuid, p_kind text, p_title text, p_body text, p_link text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_to is null or p_to = p_from then return; end if;
  if exists (select 1 from public.blocks where (blocker_id = p_to and blocked_id = p_from) or (blocker_id = p_from and blocked_id = p_to)) then return; end if;
  if exists (select 1 from public.notifications where user_id = p_to and read_at is null and link = left(p_link, 200) and title = left(p_title, 160)) then return; end if;
  perform public.notify(p_to, p_kind, p_title, p_body, p_link);
end $$;
create function public.name_of(p uuid) returns text language sql stable security definer set search_path = public as $$ select coalesce(nullif(btrim(full_name), ''), 'Someone') from public.profiles where id = p $$;

create function public.tell_comment() returns trigger language plpgsql security definer set search_path = public as $$
declare author uuid; parent uuid; who text := public.name_of(new.user_id);
begin
  select author_id into author from public.posts where id = new.post_id;
  if new.parent_id is not null then select user_id into parent from public.comments where id = new.parent_id; perform public.tell(parent, new.user_id, 'community', who || ' replied to you', left(new.body, 120), '/post/' || new.post_id); end if;
  if author is distinct from parent then perform public.tell(author, new.user_id, 'community', who || ' commented on your post', left(new.body, 120), '/post/' || new.post_id); end if;
  return new;
end $$;
create trigger comments_tell after insert on public.comments for each row execute function public.tell_comment();

create function public.tell_reaction() returns trigger language plpgsql security definer set search_path = public as $$
declare p public.posts;
begin
  select * into p from public.posts where id = new.post_id;
  -- one message per post until it is read, so a popular post does not flood its writer
  if not exists (select 1 from public.notifications where user_id = p.author_id and read_at is null and link = '/post/' || p.id and title like '% appreciated your post') then
    perform public.tell(p.author_id, new.user_id, 'community', public.name_of(new.user_id) || ' appreciated your post', left(coalesce(nullif(p.title, ''), p.body), 120), '/post/' || p.id); end if;
  return new;
end $$;
create trigger reactions_tell after insert on public.reactions for each row execute function public.tell_reaction();

create function public.tell_follow() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.notifications where user_id = new.creator_id and link = '/person/' || new.follower_id and title like '% follows you' and created_at > now() - interval '7 days') then   -- follow, unfollow, follow: one message
    perform public.tell(new.creator_id, new.follower_id, 'network', public.name_of(new.follower_id) || ' follows you', '', '/person/' || new.follower_id); end if;
  return new;
end $$;
create trigger creator_follows_tell after insert on public.creator_follows for each row execute function public.tell_follow();

create function public.tell_message() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then perform public.tell(new.recipient_id, new.sender_id, 'network', 'New message from ' || public.name_of(new.sender_id), '', '/messages/' || new.sender_id);
  elsif new.read_at is not null and old.read_at is null then update public.notifications set read_at = now() where user_id = new.recipient_id and read_at is null and link = '/messages/' || new.sender_id; end if;   -- reading the chat clears its message
  return new;
end $$;
create trigger messages_tell after insert or update of read_at on public.messages for each row execute function public.tell_message();

create function public.tell_event_cancelled() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.starts_at > now() then
    insert into public.notifications (user_id, kind, title, body, link) select r.user_id, 'community', left('Cancelled: ' || old.title, 160), case when r.paid_paise > 0 then '₹' || (r.paid_paise / 100) || ' (demo money) is back in your wallet' else 'The host cancelled this event.' end, '/events' from public.registrations r where r.event_id = old.id and r.user_id <> old.created_by;
  end if;
  return old;
end $$;
create trigger events_tell_cancelled before delete on public.events for each row execute function public.tell_event_cancelled();

create function public.tell_round_closed() returns trigger language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if old.settled = 'held' and new.settled in ('released', 'refunded') then select title into t from public.campaigns where id = new.campaign_id;
    perform public.notify(new.user_id, 'finance', case when new.settled = 'released' then 'Round reached its goal: ' else 'Round closed below its goal: ' end || t, case when new.settled = 'released' then 'Your demo pledge went to the company.' else 'Your demo money is back in your wallet.' end, '/campaign/' || new.campaign_id); end if;
  return new;
end $$;
create trigger campaign_interests_tell after update of settled on public.campaign_interests for each row execute function public.tell_round_closed();

revoke all on function public.guard_campaign_new(), public.guard_post_images(), public.post_files_gone(), public.tell(uuid, uuid, text, text, text, text), public.name_of(uuid), public.tell_comment(), public.tell_reaction(), public.tell_follow(), public.tell_message(), public.tell_event_cancelled(), public.tell_round_closed() from public, anon, authenticated;

-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0014', 'testing_fixes');

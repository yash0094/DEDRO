-- =============================================================================
-- Migration 0017: exchange (group chats and private communities; first written as 0016, renumbered before it ran anywhere live)
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0016') then
    raise exception 'Run the earlier migrations first: this database is not at 0016 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0017') then
    raise exception 'Migration 0017 was already applied. Nothing was changed.';
  end if;
end $$;

-- ---- your changes go here (use alter table / create function; never drop a table that holds users' data) ----
-- Every new table needs: row level security, its rules, the three guest rules, and written permissions, for example:
--   grant select, insert, update, delete on public.my_table to authenticated;
-- Every new function needs: revoke all ... from public, anon;  grant execute ... to authenticated;  (Supabase no longer opens them by itself)



-- Phase 1 of the ecosystem plan (docs/ECOSYSTEM_PLAN.md): talking. Group chats, replies, reactions, polls, files, voice and video messages,
-- message search, private communities, company channels and community topics. One-to-one messages keep their table and their rules;
-- they only gain replies, reactions and files. Nothing existing is removed.

-- =============================================================================
-- 1. Files in chats. A private bucket. Each file lives in the sender's own folder (so the existing limit of 300 files and 150 MB a person
--    counts it), and can be opened only by the people who can read the message it belongs to.
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-files', 'chat-files', false, 15728640, array['image/jpeg','image/png','image/webp','image/gif','application/pdf','text/plain','text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation','audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/aac','video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
alter table public.file_cleanup drop constraint file_cleanup_bucket_check;
alter table public.file_cleanup add constraint file_cleanup_bucket_check check (bucket in ('private-docs','motion-media','public-media','chat-files'));

-- =============================================================================
-- 2. One-to-one messages gain a reply, a file and nothing else. A message may be only a file.
-- =============================================================================
alter table public.messages add column reply_to uuid references public.messages(id) on delete set null,
  add column file_path text unique check (file_path is null or char_length(file_path) between 10 and 300),
  add column file_kind text check (file_kind in ('image', 'file', 'voice', 'video')),
  add column file_name text check (char_length(file_name) <= 120),
  add column file_size bigint check (file_size > 0 and file_size <= 15728640),
  add column file_seconds int check (file_seconds between 0 and 600),
  add constraint messages_file_complete check ((file_path is null) = (file_kind is null));
alter table public.messages drop constraint messages_body_check;
alter table public.messages add constraint messages_body_check check (char_length(body) <= 2000 and (char_length(btrim(body)) >= 1 or file_path is not null));
create index messages_reply_to on public.messages (reply_to) where reply_to is not null;

-- The file must already be uploaded, into the sender's own folder of chat-files.
create function public.chat_file_ok(p_path text, p_owner uuid) returns boolean
language sql stable security definer set search_path = public, storage as $$
  select p_path is null or (split_part(p_path, '/', 1) = p_owner::text and p_path !~ '\.\.'
    and exists (select 1 from storage.objects o where o.bucket_id = 'chat-files' and o.name = p_path)) $$;

create or replace function public.guard_message() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if not public.is_trusted() then new.sender_id := auth.uid(); new.read_at := null; end if;
    if not public.is_connected(new.sender_id, new.recipient_id) then raise exception 'not_connected'; end if;
    if not public.is_trusted() and not public.chat_file_ok(new.file_path, new.sender_id) then raise exception 'file_missing'; end if;
    if new.reply_to is not null and not exists (select 1 from public.messages m where m.id = new.reply_to
        and least(m.sender_id, m.recipient_id) = least(new.sender_id, new.recipient_id) and greatest(m.sender_id, m.recipient_id) = greatest(new.sender_id, new.recipient_id)) then
      raise exception 'not_found';
    end if;
  else
    if new.body is distinct from old.body or new.sender_id is distinct from old.sender_id or new.recipient_id is distinct from old.recipient_id
       or new.reply_to is distinct from old.reply_to or new.file_path is distinct from old.file_path or new.file_kind is distinct from old.file_kind
       or new.file_name is distinct from old.file_name or new.file_size is distinct from old.file_size or new.file_seconds is distinct from old.file_seconds then
      raise exception 'not allowed';
    end if;
  end if;
  return new;
end $$;

-- The chat list says "Photo" or "Voice message" for a message that is only a file.
create or replace function public.my_chats() returns table (peer uuid, body text, mine boolean, created_at timestamptz, unread bigint)
language sql stable security definer set search_path = public as $$
  with m as (select case when sender_id = auth.uid() then recipient_id else sender_id end p, * from public.messages where (sender_id = auth.uid() or recipient_id = auth.uid()) and not exists (select 1 from public.blocks b where b.blocker_id = auth.uid() and b.blocked_id = sender_id)),
  l as (select distinct on (p) p, case when m.body = '' then case m.file_kind when 'voice' then 'Voice message' when 'video' then 'Video' when 'image' then 'Photo' else 'File' end else m.body end body, m.sender_id = auth.uid() mine, m.created_at from m order by p, m.created_at desc)
  select l.p, l.body, l.mine, l.created_at, (select count(*) from m where m.p = l.p and m.recipient_id = auth.uid() and m.read_at is null) from l order by l.created_at desc limit 200 $$;

-- =============================================================================
-- 3. Group chats. Owner (one), admins and members. Only members read and write; people you blocked are hidden from you.
-- =============================================================================
create table public.conversations (
  id               uuid primary key default gen_random_uuid(),
  title            text not null check (char_length(btrim(title)) between 2 and 80),
  about            text not null default '' check (char_length(about) <= 300),
  created_by       uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  only_admins_post boolean not null default false,
  last_message_at  timestamptz not null default now(),
  created_at       timestamptz not null default now()
);
create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  role            text not null default 'member' check (role in ('owner', 'admin', 'member')),
  added_by        uuid references public.profiles(id) on delete set null,
  joined_at       timestamptz not null default now(),
  last_read_at    timestamptz not null default now(),
  muted           boolean not null default false,
  primary key (conversation_id, user_id)
);
create index conversation_members_user on public.conversation_members (user_id);
create index conversation_members_added_by on public.conversation_members (added_by);
create index conversations_created_by on public.conversations (created_by);
create unique index conversation_one_owner on public.conversation_members (conversation_id) where role = 'owner';
create table public.group_messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id       uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  kind            text not null default 'text' check (kind in ('text', 'poll', 'system')),
  body            text not null default '' check (char_length(body) <= 2000),
  reply_to        uuid references public.group_messages(id) on delete set null,
  file_path       text unique check (file_path is null or char_length(file_path) between 10 and 300),
  file_kind       text check (file_kind in ('image', 'file', 'voice', 'video')),
  file_name       text check (char_length(file_name) <= 120),
  file_size       bigint check (file_size > 0 and file_size <= 15728640),
  file_seconds    int check (file_seconds between 0 and 600),
  created_at      timestamptz not null default now(),
  check ((file_path is null) = (file_kind is null)),
  check (kind <> 'text' or char_length(btrim(body)) >= 1 or file_path is not null)
);
create index group_messages_recent on public.group_messages (conversation_id, created_at desc);
create index group_messages_sender on public.group_messages (sender_id);
create index group_messages_reply_to on public.group_messages (reply_to) where reply_to is not null;

create function public.conv_role(p uuid) returns text language sql stable security definer set search_path = public as $$
  select role from public.conversation_members where conversation_id = p and user_id = auth.uid() $$;
create function public.is_conv_member(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.conversation_members where conversation_id = p and user_id = auth.uid()) $$;

alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.group_messages enable row level security;
create policy "members read the group" on public.conversations for select to authenticated using (public.is_conv_member(id));
create policy "admins change the group" on public.conversations for update to authenticated using (public.conv_role(id) in ('owner', 'admin')) with check (public.conv_role(id) in ('owner', 'admin'));
create policy "the owner deletes the group" on public.conversations for delete to authenticated using (public.conv_role(id) = 'owner');
create policy "members see members" on public.conversation_members for select to authenticated using (public.is_conv_member(conversation_id));
create policy "you change your own reading and sound" on public.conversation_members for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "members read messages" on public.group_messages for select to authenticated using (public.is_conv_member(conversation_id));
create policy "hide people you blocked" on public.group_messages as restrictive for select to authenticated using (not public.i_blocked(sender_id));
create policy "members write" on public.group_messages for insert to authenticated with check (sender_id = auth.uid() and kind = 'text' and public.is_conv_member(conversation_id));
create policy "the sender or an admin deletes" on public.group_messages for delete to authenticated using (sender_id = auth.uid() or public.conv_role(conversation_id) in ('owner', 'admin'));

create function public.guard_conversation() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_trusted() and (new.id is distinct from old.id or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at
     or (new.last_message_at is distinct from old.last_message_at and coalesce(current_setting('dedro.chat_touch', true), '') <> 'on')) then raise exception 'not allowed'; end if;
  return new;
end $$;
create trigger conversations_guard before update on public.conversations for each row execute function public.guard_conversation();
create function public.guard_conv_member() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_trusted() and coalesce(current_setting('dedro.chat_admin', true), '') <> 'on'
     and (new.role is distinct from old.role or new.user_id is distinct from old.user_id or new.conversation_id is distinct from old.conversation_id
          or new.added_by is distinct from old.added_by or new.joined_at is distinct from old.joined_at) then raise exception 'not allowed'; end if;
  if new.last_read_at > now() then new.last_read_at := now(); end if;
  return new;
end $$;
create trigger conversation_members_guard before update on public.conversation_members for each row execute function public.guard_conv_member();
create function public.guard_group_message() returns trigger language plpgsql security definer set search_path = public as $$
declare c public.conversations;
begin
  select * into c from public.conversations where id = new.conversation_id;
  if not public.is_trusted() then
    new.sender_id := auth.uid(); new.created_at := now();
    if c.only_admins_post and coalesce(public.conv_role(new.conversation_id), '') not in ('owner', 'admin') then raise exception 'admins_only'; end if;
    if not public.chat_file_ok(new.file_path, new.sender_id) then raise exception 'file_missing'; end if;
  end if;
  if new.reply_to is not null and not exists (select 1 from public.group_messages m where m.id = new.reply_to and m.conversation_id = new.conversation_id) then raise exception 'not_found'; end if;
  perform set_config('dedro.chat_touch', 'on', true);
  update public.conversations set last_message_at = now() where id = new.conversation_id;
  perform set_config('dedro.chat_touch', 'off', true);
  return new;
end $$;
create trigger group_messages_guard before insert on public.group_messages for each row execute function public.guard_group_message();
create trigger group_messages_rate before insert on public.group_messages for each row execute function public.rate_limit('sender_id', '100', '1 hour');


-- Starting, filling and leaving a group happen only through these functions, so the rules cannot be skipped.
-- You can add only people you are connected with, and nobody who blocked you or whom you blocked. At most 256 members.
create function public.chat_can_add(p_user uuid) returns boolean language sql stable security definer set search_path = public as $$
  select p_user <> auth.uid() and public.is_connected(auth.uid(), p_user) and not public.either_blocked(p_user)
     and not exists (select 1 from public.account_status s where s.user_id = p_user and s.suspended_at is not null) $$;

create function public.create_group(p_title text, p_members uuid[], p_about text default '') returns uuid
language plpgsql security definer set search_path = public as $$
declare g uuid; u uuid; n int := 0;
begin
  if auth.uid() is null or public.is_guest() then raise exception 'sign_in_required'; end if;
  if coalesce(array_length(p_members, 1), 0) = 0 then raise exception 'pick_people'; end if;
  if array_length(p_members, 1) > 255 then raise exception 'too_many_people'; end if;
  insert into public.conversations (title, about, created_by) values (btrim(p_title), left(coalesce(btrim(p_about), ''), 300), auth.uid()) returning id into g;
  insert into public.conversation_members (conversation_id, user_id, role, added_by) values (g, auth.uid(), 'owner', auth.uid());
  foreach u in array (select array_agg(distinct x) from unnest(p_members) x) loop
    if not public.chat_can_add(u) then raise exception 'not_connected'; end if;
    insert into public.conversation_members (conversation_id, user_id, role, added_by) values (g, u, 'member', auth.uid());
    perform public.tell(u, auth.uid(), 'network', public.name_of(auth.uid()) || ' added you to ' || btrim(p_title), '', '/messages/group/' || g);
    n := n + 1;
  end loop;
  insert into public.group_messages (conversation_id, sender_id, kind, body) values (g, auth.uid(), 'system', public.name_of(auth.uid()) || ' started the group');
  return g;
end $$;

create function public.add_group_members(p_conversation uuid, p_members uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare u uuid; n int := 0; t text;
begin
  if auth.uid() is null or public.is_guest() then raise exception 'sign_in_required'; end if;
  if coalesce(public.conv_role(p_conversation), '') not in ('owner', 'admin') then raise exception 'not allowed'; end if;
  if (select count(*) from public.conversation_members where conversation_id = p_conversation) + coalesce(array_length(p_members, 1), 0) > 256 then raise exception 'too_many_people'; end if;
  select title into t from public.conversations where id = p_conversation;
  foreach u in array (select array_agg(distinct x) from unnest(p_members) x) loop
    if exists (select 1 from public.conversation_members where conversation_id = p_conversation and user_id = u) then continue; end if;
    if not public.chat_can_add(u) then raise exception 'not_connected'; end if;
    insert into public.conversation_members (conversation_id, user_id, role, added_by) values (p_conversation, u, 'member', auth.uid());
    insert into public.group_messages (conversation_id, sender_id, kind, body) values (p_conversation, auth.uid(), 'system', public.name_of(auth.uid()) || ' added ' || public.name_of(u));
    perform public.tell(u, auth.uid(), 'network', public.name_of(auth.uid()) || ' added you to ' || t, '', '/messages/group/' || p_conversation);
    n := n + 1;
  end loop;
  return n;
end $$;

create function public.remove_group_member(p_conversation uuid, p_user uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me text := public.conv_role(p_conversation); them text;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  select role into them from public.conversation_members where conversation_id = p_conversation and user_id = p_user;
  if them is null then return 'not_found'; end if;
  if p_user = auth.uid() then return 'use_leave'; end if;
  if me = 'owner' or (me = 'admin' and them = 'member') then
    delete from public.conversation_members where conversation_id = p_conversation and user_id = p_user;
    insert into public.group_messages (conversation_id, sender_id, kind, body) values (p_conversation, auth.uid(), 'system', public.name_of(auth.uid()) || ' removed ' || public.name_of(p_user));
    return 'ok';
  end if;
  return 'not allowed';
end $$;

-- Leaving: if the owner leaves, the longest-standing admin (or else member) becomes the owner. The last person to leave deletes the group.
create function public.leave_group(p_conversation uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me text := public.conv_role(p_conversation); heir uuid;
begin
  if me is null then return 'not_found'; end if;
  delete from public.conversation_members where conversation_id = p_conversation and user_id = auth.uid();
  if not exists (select 1 from public.conversation_members where conversation_id = p_conversation) then
    delete from public.conversations where id = p_conversation; return 'ok';
  end if;
  if me = 'owner' then
    select user_id into heir from public.conversation_members where conversation_id = p_conversation order by (role = 'admin') desc, joined_at limit 1;
    perform set_config('dedro.chat_admin', 'on', true);
    update public.conversation_members set role = 'owner' where conversation_id = p_conversation and user_id = heir;
    perform set_config('dedro.chat_admin', 'off', true);
  end if;
  insert into public.group_messages (conversation_id, sender_id, kind, body) values (p_conversation, auth.uid(), 'system', public.name_of(auth.uid()) || ' left');
  return 'ok';
end $$;

create function public.set_group_role(p_conversation uuid, p_user uuid, p_role text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if public.conv_role(p_conversation) is distinct from 'owner' then return 'not allowed'; end if;
  if p_role not in ('admin', 'member', 'owner') or p_user = auth.uid() then return 'not allowed'; end if;
  if not exists (select 1 from public.conversation_members where conversation_id = p_conversation and user_id = p_user) then return 'not_found'; end if;
  perform set_config('dedro.chat_admin', 'on', true);
  if p_role = 'owner' then update public.conversation_members set role = 'admin' where conversation_id = p_conversation and user_id = auth.uid(); end if;
  update public.conversation_members set role = p_role where conversation_id = p_conversation and user_id = p_user;
  perform set_config('dedro.chat_admin', 'off', true);
  return 'ok';
end $$;

-- Your groups, newest activity first, with the last message and how many you have not read.
create function public.my_groups() returns table (id uuid, title text, role text, members bigint, last_body text, last_sender text, last_at timestamptz, unread bigint, muted boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.title, m.role, (select count(*) from public.conversation_members x where x.conversation_id = c.id),
    l.body, l.sender, coalesce(l.created_at, c.created_at),
    (select count(*) from public.group_messages g where g.conversation_id = c.id and g.created_at > m.last_read_at and g.sender_id <> auth.uid() and g.kind <> 'system' and not public.i_blocked(g.sender_id)),
    m.muted
  from public.conversation_members m join public.conversations c on c.id = m.conversation_id
  left join lateral (select case when g.kind = 'poll' then 'Poll: ' || g.body when g.body = '' then case g.file_kind when 'voice' then 'Voice message' when 'video' then 'Video' when 'image' then 'Photo' else 'File' end else g.body end body,
      case when g.kind = 'system' then null when g.sender_id = auth.uid() then 'You' else public.name_of(g.sender_id) end sender, g.created_at
    from public.group_messages g where g.conversation_id = c.id and not public.i_blocked(g.sender_id) order by g.created_at desc limit 1) l on true
  where m.user_id = auth.uid() order by coalesce(l.created_at, c.created_at) desc limit 200 $$;

-- =============================================================================
-- 4. Reactions (six kinds) on one-to-one and group messages. Only people who can read the message can react.
-- =============================================================================
create table public.chat_reactions (
  id               bigint generated always as identity primary key,
  dm_id            uuid references public.messages(id) on delete cascade,
  group_message_id uuid references public.group_messages(id) on delete cascade,
  user_id          uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  emoji            text not null check (emoji in ('👍', '❤️', '😂', '🎉', '🙏', '👀')),
  created_at       timestamptz not null default now(),
  check (num_nonnulls(dm_id, group_message_id) = 1)
);
create unique index chat_reactions_dm on public.chat_reactions (dm_id, user_id, emoji) where dm_id is not null;
create unique index chat_reactions_group on public.chat_reactions (group_message_id, user_id, emoji) where group_message_id is not null;
create index chat_reactions_user on public.chat_reactions (user_id);
create function public.can_read_chat(p_dm uuid, p_group uuid) returns boolean language sql stable security definer set search_path = public as $$
  select case when p_dm is not null then exists (select 1 from public.messages m where m.id = p_dm and auth.uid() in (m.sender_id, m.recipient_id))
              else exists (select 1 from public.group_messages g where g.id = p_group and public.is_conv_member(g.conversation_id)) end $$;
alter table public.chat_reactions enable row level security;
create policy "readers see reactions" on public.chat_reactions for select to authenticated using (public.can_read_chat(dm_id, group_message_id));
create policy "readers react" on public.chat_reactions for insert to authenticated with check (user_id = auth.uid() and public.can_read_chat(dm_id, group_message_id));
create policy "take your reaction back" on public.chat_reactions for delete to authenticated using (user_id = auth.uid());
create trigger chat_reactions_rate before insert on public.chat_reactions for each row execute function public.rate_limit('user_id', '300', '1 hour');

-- =============================================================================
-- 5. Polls in group chats. One question, 2 to 10 answers, one or several choices, an optional closing time.
-- =============================================================================
create table public.chat_polls (
  message_id uuid primary key references public.group_messages(id) on delete cascade,
  options    text[] not null check (array_length(options, 1) between 2 and 10),
  multiple   boolean not null default false,
  closes_at  timestamptz
);
create table public.chat_poll_votes (
  message_id uuid not null references public.chat_polls(message_id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  option     smallint not null check (option between 0 and 9),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id, option)
);
create index chat_poll_votes_user on public.chat_poll_votes (user_id);
alter table public.chat_polls enable row level security;
alter table public.chat_poll_votes enable row level security;
create policy "members see polls" on public.chat_polls for select to authenticated using (public.can_read_chat(null, message_id));
create policy "members see votes" on public.chat_poll_votes for select to authenticated using (public.can_read_chat(null, message_id));

create function public.send_chat_poll(p_conversation uuid, p_question text, p_options text[], p_multiple boolean default false, p_closes_at timestamptz default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare m uuid; o text[];
begin
  if auth.uid() is null or public.is_guest() then raise exception 'sign_in_required'; end if;
  if not public.is_conv_member(p_conversation) then raise exception 'not allowed'; end if;
  select array_agg(left(btrim(x), 100)) into o from unnest(p_options) x where char_length(btrim(x)) > 0;
  if char_length(btrim(coalesce(p_question, ''))) < 3 or coalesce(array_length(o, 1), 0) not between 2 and 10 then raise exception 'poll_incomplete'; end if;
  if p_closes_at is not null and p_closes_at < now() + interval '5 minutes' then raise exception 'poll_date'; end if;
  insert into public.group_messages (conversation_id, sender_id, kind, body) values (p_conversation, auth.uid(), 'poll', left(btrim(p_question), 200)) returning id into m;
  insert into public.chat_polls (message_id, options, multiple, closes_at) values (m, o, coalesce(p_multiple, false), p_closes_at);
  return m;
end $$;

create function public.vote_chat_poll(p_message uuid, p_options int[]) returns text
language plpgsql security definer set search_path = public as $$
declare p public.chat_polls; x int;
begin
  if auth.uid() is null or public.is_guest() then return 'sign_in_required'; end if;
  select * into p from public.chat_polls where message_id = p_message;
  if not found or not public.can_read_chat(null, p_message) then return 'not_found'; end if;
  if p.closes_at is not null and p.closes_at < now() then return 'poll_closed'; end if;
  if not p.multiple and coalesce(array_length(p_options, 1), 0) > 1 then return 'one_answer'; end if;
  delete from public.chat_poll_votes where message_id = p_message and user_id = auth.uid();
  foreach x in array coalesce(p_options, '{}') loop
    if x < 0 or x >= array_length(p.options, 1) then raise exception 'not_found'; end if;
    insert into public.chat_poll_votes (message_id, user_id, option) values (p_message, auth.uid(), x) on conflict do nothing;
  end loop;
  return 'ok';
end $$;

-- =============================================================================
-- 6. Searching your own messages: one-to-one and groups. Only what you can read; people you blocked are left out.
-- =============================================================================
create function public.search_my_messages(p_q text, p_limit int default 30) returns table (kind text, chat_id uuid, chat_title text, message_id uuid, body text, sender text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  with w as (select '%' || replace(replace(replace(left(btrim(coalesce(p_q, '')), 60), '\', '\\'), '%', '\%'), '_', '\_') || '%' pat where char_length(btrim(coalesce(p_q, ''))) >= 2 and auth.uid() is not null),
  d as (select 'person'::text kind, case when m.sender_id = auth.uid() then m.recipient_id else m.sender_id end chat_id, m.id, m.body, m.sender_id, m.created_at
        from public.messages m, w where (m.sender_id = auth.uid() or m.recipient_id = auth.uid()) and (m.body ilike w.pat or m.file_name ilike w.pat)
        order by m.created_at desc limit 200),
  g as (select 'group'::text kind, x.conversation_id chat_id, x.id, x.body, x.sender_id, x.created_at
        from public.group_messages x join public.conversation_members cm on cm.conversation_id = x.conversation_id and cm.user_id = auth.uid(), w
        where x.kind <> 'system' and (x.body ilike w.pat or x.file_name ilike w.pat) order by x.created_at desc limit 200)
  select a.kind, a.chat_id, case when a.kind = 'group' then (select title from public.conversations where id = a.chat_id) else public.name_of(a.chat_id) end,
    a.id, a.body, case when a.sender_id = auth.uid() then 'You' else public.name_of(a.sender_id) end, a.created_at
  from (select * from d union all select * from g) a where not public.i_blocked(a.sender_id)
  order by a.created_at desc limit least(greatest(coalesce(p_limit, 30), 1), 100) $$;
do $$ begin
  if exists (select 1 from pg_opclass o join pg_namespace n on n.oid = o.opcnamespace where o.opcname = 'gin_trgm_ops' and n.nspname = 'extensions') then
    execute 'create index if not exists group_messages_body_trgm on public.group_messages using gin (body extensions.gin_trgm_ops)';
    execute 'create index if not exists messages_body_trgm on public.messages using gin (body extensions.gin_trgm_ops)';
  end if;
end $$;

-- =============================================================================
-- 7. Files: who may open them, and the clean-up list when a message goes.
-- =============================================================================
create policy "dedro: chat files into your own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-files' and (storage.foldername(name))[1] = auth.uid()::text and name !~ '\.\.' and not public.is_guest());
create policy "dedro: chat files for those who can read the message" on storage.objects for select to authenticated
  using (bucket_id = 'chat-files' and ((storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.messages m where m.file_path = objects.name and auth.uid() in (m.sender_id, m.recipient_id))
    or exists (select 1 from public.group_messages g where g.file_path = objects.name and public.is_conv_member(g.conversation_id))));
create policy "dedro: delete your own chat files" on storage.objects for delete to authenticated
  using (bucket_id = 'chat-files' and (storage.foldername(name))[1] = auth.uid()::text);
create function public.queue_chat_file() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.file_path is not null then insert into public.file_cleanup (bucket, path, owner_id) values ('chat-files', old.file_path, old.sender_id) on conflict (path) do nothing; end if;
  return old;
end $$;
create trigger messages_file_cleanup after delete on public.messages for each row execute function public.queue_chat_file();
create trigger group_messages_file_cleanup after delete on public.group_messages for each row execute function public.queue_chat_file();

-- =============================================================================
-- 8. Reporting a chat message. The words are copied into the report when it is made, because DEDRO's team cannot read private chats.
-- =============================================================================
alter table public.reports drop constraint reports_target_type_check;
alter table public.reports add constraint reports_target_type_check check (target_type in ('post', 'comment', 'profile', 'company', 'listing', 'message'));
alter table public.reports add column excerpt text not null default '' check (char_length(excerpt) <= 2000);
create function public.guard_report_excerpt() returns trigger language plpgsql security definer set search_path = public as $$
declare b text;
begin
  if new.target_type = 'message' then
    select coalesce(nullif(m.body, ''), '[' || coalesce(m.file_kind, 'message') || ']') into b from public.messages m where m.id = new.target_id and new.reporter_id in (m.sender_id, m.recipient_id);
    if b is null then select coalesce(nullif(g.body, ''), '[' || coalesce(g.file_kind, 'message') || ']') into b from public.group_messages g
      join public.conversation_members cm on cm.conversation_id = g.conversation_id and cm.user_id = new.reporter_id where g.id = new.target_id; end if;
    if b is null then raise exception 'not_found'; end if;
    new.excerpt := left(b, 2000);
  elsif not public.is_trusted() then new.excerpt := '';
  end if;
  return new;
end $$;
create trigger reports_excerpt before insert on public.reports for each row execute function public.guard_report_excerpt();
-- An admin may remove a reported group message (the report keeps the copied words).
create function public.admin_remove_reported_message(p_report uuid) returns text
language plpgsql security definer set search_path = public as $$
declare r public.reports;
begin
  if not public.is_admin() then return 'not allowed'; end if;
  select * into r from public.reports where id = p_report and target_type = 'message';
  if not found then return 'not_found'; end if;
  delete from public.group_messages where id = r.target_id;
  if not found then delete from public.messages where id = r.target_id; end if;
  update public.reports set status = 'resolved' where id = p_report;
  insert into public.admin_log (admin_id, action, target, detail) values (auth.uid(), 'remove_message', r.target_id::text, left(r.reason, 300));
  return 'ok';
end $$;


-- =============================================================================
-- 9. Communities: private ones, company channels, topics.
--    Private: everybody sees the name and description; only members read the discussions and the member list. People ask to join; the owner
--    or a moderator says yes. A channel belongs to a company: only the company's team starts discussions there, everybody who joined can reply.
-- =============================================================================
alter table public.communities add column visibility text not null default 'public' check (visibility in ('public', 'private')),
  add column company_id uuid references public.companies(id) on delete cascade,
  add column topic text not null default '' check (char_length(topic) <= 40);
create unique index communities_one_channel on public.communities (company_id) where company_id is not null;

create function public.community_open(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.communities c where c.id = p and (c.visibility = 'public' or public.is_member(c.id) or public.can_moderate(c.id))) $$;
-- Who may start a discussion: every member, except in a channel, where only the company's team may (replies are open to members).
create function public.can_start_thread(p uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.communities c where c.id = p and (c.company_id is null or public.is_company_member(c.company_id) or public.can_moderate(c.id))) $$;

create policy "private discussions for members" on public.threads as restrictive for select to authenticated using (public.community_open(community_id));
create policy "private member lists for members" on public.community_members as restrictive for select to authenticated using (public.community_open(community_id));
create policy "channels: the team starts discussions" on public.threads as restrictive for insert to authenticated with check (parent_id is not null or public.can_start_thread(community_id));
create policy "private: join by request" on public.community_members as restrictive for insert to authenticated
  with check (exists (select 1 from public.communities c where c.id = community_id and (c.visibility = 'public' or c.created_by = auth.uid())) or public.is_trusted());

create function public.guard_community() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_trusted() then return new; end if;
  if tg_op = 'INSERT' then
    if coalesce(current_setting('dedro.make_channel', true), '') <> 'on' then new.company_id := null; end if;          -- channels are made with create_company_channel only
  elsif new.company_id is distinct from old.company_id then raise exception 'not allowed';
  end if;
  return new;
end $$;
create trigger communities_guard before insert or update on public.communities for each row execute function public.guard_community();

create table public.community_requests (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  note         text not null default '' check (char_length(note) <= 300),
  created_at   timestamptz not null default now(),
  primary key (community_id, user_id)
);
create index community_requests_user on public.community_requests (user_id);
alter table public.community_requests enable row level security;
create policy "you and the moderators see a request" on public.community_requests for select to authenticated using (user_id = auth.uid() or public.can_moderate(community_id));
create policy "ask to join a private community" on public.community_requests for insert to authenticated
  with check (user_id = auth.uid() and not public.is_member(community_id) and exists (select 1 from public.communities c where c.id = community_id and c.visibility = 'private'));
create policy "take back or turn down" on public.community_requests for delete to authenticated using (user_id = auth.uid() or public.can_moderate(community_id));
create trigger community_requests_rate before insert on public.community_requests for each row execute function public.rate_limit('user_id', '30', '1 day');
create function public.tell_community_request() returns trigger language plpgsql security definer set search_path = public as $$
declare c public.communities;
begin
  select * into c from public.communities where id = new.community_id;
  perform public.tell(c.created_by, new.user_id, 'community', public.name_of(new.user_id) || ' asks to join ' || c.name, left(new.note, 200), '/community/' || c.id);
  return new;
end $$;
create trigger community_requests_tell after insert on public.community_requests for each row execute function public.tell_community_request();

create function public.answer_join_request(p_community uuid, p_user uuid, p_yes boolean) returns text
language plpgsql security definer set search_path = public as $$
declare c public.communities;
begin
  if not public.can_moderate(p_community) then return 'not allowed'; end if;
  select * into c from public.communities where id = p_community;
  delete from public.community_requests where community_id = p_community and user_id = p_user;
  if not found then return 'not_found'; end if;
  if p_yes then
    insert into public.community_members (community_id, user_id) values (p_community, p_user) on conflict do nothing;
    perform public.notify(p_user, 'community', 'You joined ' || c.name, '', '/community/' || p_community);
  end if;
  return 'ok';
end $$;

-- A company's channel: one per company, made by its owner or a teammate who may edit the company. It does not count as one of your communities.
create function public.create_company_channel(p_company uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare co public.companies; c uuid; nm text;
begin
  if auth.uid() is null or public.is_guest() then raise exception 'sign_in_required'; end if;
  select * into co from public.companies where id = p_company;
  if not found then raise exception 'not_found'; end if;
  if co.owner_id is distinct from auth.uid() and not public.company_can(p_company, 'profile', 'w') then raise exception 'not allowed'; end if;
  if co.status <> 'approved' then raise exception 'company_not_approved'; end if;
  select id into c from public.communities where company_id = p_company;
  if c is not null then return c; end if;
  nm := left(btrim(co.name), 51) || ' Channel';
  if exists (select 1 from public.communities where lower(name) = lower(nm)) then nm := left(btrim(co.name), 44) || ' Channel ' || left(p_company::text, 6); end if;
  perform set_config('dedro.make_channel', 'on', true);
  insert into public.communities (created_by, name, description, company_id, topic)
  values (auth.uid(), nm, left('News and questions from ' || co.name || '.', 500), p_company, left(coalesce(co.industry, ''), 40)) returning id into c;
  perform set_config('dedro.make_channel', 'off', true);
  insert into public.community_members (community_id, user_id) values (c, auth.uid()) on conflict do nothing;
  return c;
end $$;
-- People who joined a channel hear about each new discussion the company starts (at most 500 people).
create function public.tell_channel_post() returns trigger language plpgsql security definer set search_path = public as $$
declare c public.communities;
begin
  if new.parent_id is not null then return new; end if;
  select * into c from public.communities where id = new.community_id;
  if c.company_id is null then return new; end if;
  insert into public.notifications (user_id, kind, title, body, link)
  select m.user_id, 'business', left(c.name || ': ' || coalesce(nullif(new.title, ''), left(new.body, 80)), 160), '', '/community/' || c.id
  from public.community_members m where m.community_id = c.id and m.user_id <> new.author_id and not exists (select 1 from public.blocks b where b.blocker_id = m.user_id and b.blocked_id = new.author_id) limit 500;
  return new;
end $$;
create trigger threads_tell_channel after insert on public.threads for each row execute function public.tell_channel_post();

-- =============================================================================
-- 10. Plan limits: groups you started count like communities do; company channels do not count as your communities.
-- =============================================================================
insert into public.entitlements (key, audience, label, free_limit, pro_limit, business_limit, sort) values ('group_chats', 'all', 'Group chats you started', 5, 20, 100, 6);
create or replace function public.plan_used(p_user uuid, p_key text) returns bigint
language sql stable security definer set search_path = public as $$
  select case p_key
    when 'ai_questions_day' then (select coalesce(sum(n), 0) from public.ai_usage where user_id = p_user and day = current_date)
    when 'posters_month' then (select coalesce(sum(n), 0) from public.poster_usage where user_id = p_user and month = date_trunc('month', current_date)::date)
    when 'events_open' then (select count(*) from public.events where created_by = p_user and starts_at > now())
    when 'communities' then (select count(*) from public.communities where created_by = p_user and company_id is null)
    when 'group_chats' then (select count(*) from public.conversations where created_by = p_user)
    when 'deals' then (select count(*) from public.deals where user_id = p_user and stage not in ('invested', 'passed', 'archived'))
    when 'portfolios' then (select count(*) from public.portfolios where user_id = p_user)
    when 'watchlist' then (select count(*) from public.watchlist where user_id = p_user)
    when 'research_notes' then (select count(*) from public.research_notes where user_id = p_user)
    when 'companies' then (select count(*) from public.companies where owner_id = p_user and archived_at is null and status <> 'rejected')
    when 'team_members' then (select count(*) from public.company_members m join public.companies c on c.id = m.company_id where c.owner_id = p_user and m.role <> 'owner' and m.status in ('invited', 'active'))
    when 'open_roles' then (select count(*) from public.jobs j join public.companies c on c.id = j.company_id where c.owner_id = p_user and j.is_open)
    when 'open_rounds' then (select count(*) from public.campaigns r join public.companies c on c.id = r.company_id where c.owner_id = p_user and r.status = 'open' and r.review_status <> 'rejected')
    else 0 end::bigint $$;
create trigger conversations_plan_limit before insert on public.conversations for each row execute function public.enforce_plan_limit('group_chats', 'created_by');
drop trigger communities_plan_limit on public.communities;
create trigger communities_plan_limit before insert on public.communities for each row when (new.company_id is null) execute function public.enforce_plan_limit('communities', 'created_by');

-- =============================================================================
-- 11. Guests are read-only, and every permission is written out.
-- =============================================================================
do $$ declare t text; begin
  foreach t in array array['conversations', 'conversation_members', 'group_messages', 'chat_reactions', 'chat_polls', 'chat_poll_votes', 'community_requests'] loop
    execute format('create policy "guests are read-only (insert)" on public.%I as restrictive for insert to authenticated with check (not public.is_guest())', t);
    execute format('create policy "guests are read-only (update)" on public.%I as restrictive for update to authenticated using (not public.is_guest())', t);
    execute format('create policy "guests are read-only (delete)" on public.%I as restrictive for delete to authenticated using (not public.is_guest())', t);
    execute format('revoke all on public.%I from anon, authenticated', t); execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
grant update (title, about, only_admins_post) on public.conversations to authenticated;
grant delete on public.conversations to authenticated;
grant update (last_read_at, muted) on public.conversation_members to authenticated;
grant insert (conversation_id, body, reply_to, file_path, file_kind, file_name, file_size, file_seconds), delete on public.group_messages to authenticated;
grant insert (dm_id, group_message_id, emoji), delete on public.chat_reactions to authenticated;
grant insert (community_id, note), delete on public.community_requests to authenticated;
do $$ declare f record; begin
  for f in select p.oid::regprocedure::text s from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('chat_file_ok', 'guard_message', 'conv_role', 'is_conv_member',
    'guard_conversation', 'guard_conv_member', 'guard_group_message', 'chat_can_add', 'create_group', 'add_group_members', 'remove_group_member', 'leave_group', 'set_group_role', 'my_groups',
    'can_read_chat', 'send_chat_poll', 'vote_chat_poll', 'search_my_messages', 'queue_chat_file', 'guard_report_excerpt', 'admin_remove_reported_message', 'community_open', 'can_start_thread',
    'guard_community', 'tell_community_request', 'answer_join_request', 'create_company_channel', 'tell_channel_post', 'plan_used') loop
    execute 'revoke all on function ' || f.s || ' from public, anon, authenticated';
  end loop;
end $$;
grant execute on function public.conv_role(uuid), public.is_conv_member(uuid), public.create_group(text, uuid[], text), public.add_group_members(uuid, uuid[]),
  public.remove_group_member(uuid, uuid), public.leave_group(uuid), public.set_group_role(uuid, uuid, text), public.my_groups(), public.send_chat_poll(uuid, text, text[], boolean, timestamptz),
  public.vote_chat_poll(uuid, int[]), public.search_my_messages(text, int), public.admin_remove_reported_message(uuid), public.community_open(uuid), public.can_start_thread(uuid),
  public.answer_join_request(uuid, uuid, boolean), public.create_company_channel(uuid), public.can_read_chat(uuid, uuid), public.chat_can_add(uuid) to authenticated;

-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0017', 'exchange');

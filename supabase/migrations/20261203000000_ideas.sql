-- Explore Ideas: a Twitter + Discord style space for sharing ideas in channels.
-- Safety built in: terms must be accepted to post, per-hour rate limits,
-- blocked authors are hidden from the blocker, admins can remove content.

create table public.ideas (
  id          uuid primary key default gen_random_uuid(),
  author_id   uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  channel     text not null default 'general'
              check (channel in ('general','startups','careers','investing','feedback')),
  body        text not null check (char_length(btrim(body)) between 1 and 500),
  like_count  int  not null default 0,
  reply_count int  not null default 0,
  created_at  timestamptz not null default now()
);
create index ideas_channel_created_idx on public.ideas (channel, created_at desc);
create index ideas_created_idx on public.ideas (created_at desc);
create index ideas_author_idx on public.ideas (author_id, created_at desc);

create table public.idea_replies (
  id         uuid primary key default gen_random_uuid(),
  idea_id    uuid not null references public.ideas(id) on delete cascade,
  author_id  uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  body       text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
create index idea_replies_idea_created_idx on public.idea_replies (idea_id, created_at);
create index idea_replies_author_idx on public.idea_replies (author_id, created_at desc);

create table public.idea_likes (
  idea_id    uuid not null references public.ideas(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (idea_id, user_id)
);
create index idea_likes_user_idx on public.idea_likes (user_id);

alter table public.ideas        enable row level security;
alter table public.idea_replies enable row level security;
alter table public.idea_likes   enable row level security;

-- Who may post: signed in, has accepted the terms.
create or replace function public.can_post()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and terms_accepted_at is not null)
$$;
revoke all on function public.can_post() from public, anon;
grant execute on function public.can_post() to authenticated;

-- Has the signed-in user blocked this author?
create or replace function public.is_blocked_by_me(author uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks where blocker_id = auth.uid() and blocked_id = author)
$$;
revoke all on function public.is_blocked_by_me(uuid) from public, anon;
grant execute on function public.is_blocked_by_me(uuid) to authenticated;

create policy "read ideas unless author is blocked" on public.ideas
  for select to authenticated using (not public.is_blocked_by_me(author_id));
create policy "post ideas after accepting terms" on public.ideas
  for insert to authenticated with check (author_id = auth.uid() and public.can_post());
create policy "author or admin deletes idea" on public.ideas
  for delete to authenticated using (author_id = auth.uid() or public.is_admin());

create policy "read replies unless author is blocked" on public.idea_replies
  for select to authenticated using (not public.is_blocked_by_me(author_id));
create policy "reply after accepting terms" on public.idea_replies
  for insert to authenticated with check (author_id = auth.uid() and public.can_post());
create policy "author or admin deletes reply" on public.idea_replies
  for delete to authenticated using (author_id = auth.uid() or public.is_admin());

create policy "read likes" on public.idea_likes
  for select to authenticated using (true);
create policy "like as yourself" on public.idea_likes
  for insert to authenticated with check (user_id = auth.uid());
create policy "unlike yourself" on public.idea_likes
  for delete to authenticated using (user_id = auth.uid());

-- Rate limits: stops spam floods (20 ideas / 60 replies per hour per person).
create or replace function public.limit_ideas()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.ideas where author_id = new.author_id and created_at > now() - interval '1 hour') >= 20 then
    raise exception 'You are posting too fast. Please try again later.';
  end if;
  return new;
end $$;
create trigger ideas_rate_limit before insert on public.ideas
  for each row execute function public.limit_ideas();

create or replace function public.limit_replies()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.idea_replies where author_id = new.author_id and created_at > now() - interval '1 hour') >= 60 then
    raise exception 'You are replying too fast. Please try again later.';
  end if;
  return new;
end $$;
create trigger replies_rate_limit before insert on public.idea_replies
  for each row execute function public.limit_replies();

-- Counters are kept by triggers only; clients can never edit them (no UPDATE policy).
create or replace function public.count_likes()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then update public.ideas set like_count = like_count + 1 where id = new.idea_id;
  else update public.ideas set like_count = greatest(like_count - 1, 0) where id = old.idea_id; end if;
  return null;
end $$;
create trigger likes_count after insert or delete on public.idea_likes
  for each row execute function public.count_likes();

create or replace function public.count_replies()
returns trigger language plpgsql security definer set search_path = public as $$
declare owner uuid;
begin
  if tg_op = 'INSERT' then
    update public.ideas set reply_count = reply_count + 1 where id = new.idea_id returning author_id into owner;
    if owner is not null and owner <> new.author_id then
      perform public.notify(owner, 'idea_reply', 'New reply on your idea', left(new.body, 120), 'ideas', new.idea_id);
    end if;
  else
    update public.ideas set reply_count = greatest(reply_count - 1, 0) where id = old.idea_id;
  end if;
  return null;
end $$;
create trigger replies_count after insert or delete on public.idea_replies
  for each row execute function public.count_replies();

-- Live updates for the thread screen (skipped where realtime is not installed).
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.idea_replies;
  end if;
end $$;

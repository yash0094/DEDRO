-- Communities (Discord-style groups) + a server-side "no guests" rule for posting.
-- Run this once in Supabase -> SQL Editor. Safe to run twice.

-- 1) Guests (Quick start accounts) can never post, even if they bypass the app.
create or replace function public.can_post()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) = false
     and exists (select 1 from public.profiles where id = auth.uid() and terms_accepted_at is not null)
$$;
revoke all on function public.can_post() from public, anon;
grant execute on function public.can_post() to authenticated;

-- 2) Communities and members
create table if not exists public.communities (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  name         text not null check (char_length(btrim(name)) between 3 and 40),
  description  text not null default '' check (char_length(description) <= 300),
  member_count int  not null default 0,
  created_at   timestamptz not null default now()
);
create unique index if not exists communities_name_lower_idx on public.communities (lower(btrim(name)));
create index if not exists communities_created_idx on public.communities (created_at desc);

create table if not exists public.community_members (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  role         text not null default 'member' check (role in ('owner','mod','member')),
  joined_at    timestamptz not null default now(),
  primary key (community_id, user_id)
);
create index if not exists community_members_user_idx on public.community_members (user_id);

alter table public.communities        enable row level security;
alter table public.community_members  enable row level security;

create or replace function public.is_community_member(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.community_members where community_id = cid and user_id = auth.uid())
$$;
create or replace function public.is_community_mod(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.community_members where community_id = cid and user_id = auth.uid() and role in ('owner','mod'))
$$;
revoke all on function public.is_community_member(uuid), public.is_community_mod(uuid) from public, anon;
grant execute on function public.is_community_member(uuid), public.is_community_mod(uuid) to authenticated;

drop policy if exists "read communities" on public.communities;
create policy "read communities" on public.communities for select to authenticated using (true);
drop policy if exists "create community" on public.communities;
create policy "create community" on public.communities for insert to authenticated
  with check (owner_id = auth.uid() and public.can_post());
drop policy if exists "owner or admin deletes community" on public.communities;
create policy "owner or admin deletes community" on public.communities for delete to authenticated
  using (owner_id = auth.uid() or public.is_admin());

drop policy if exists "read members" on public.community_members;
create policy "read members" on public.community_members for select to authenticated using (true);
drop policy if exists "join as member" on public.community_members;
create policy "join as member" on public.community_members for insert to authenticated
  with check (user_id = auth.uid() and role = 'member' and public.can_post());
drop policy if exists "leave or be removed" on public.community_members;
create policy "leave or be removed" on public.community_members for delete to authenticated
  using ((user_id = auth.uid() and role <> 'owner')
      or (public.is_community_mod(community_id) and role = 'member'));

-- The creator becomes the owner automatically; counts are kept by triggers only.
create or replace function public.community_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.community_members (community_id, user_id, role) values (new.id, new.owner_id, 'owner');
  return null;
end $$;
drop trigger if exists communities_owner on public.communities;
create trigger communities_owner after insert on public.communities
  for each row execute function public.community_after_insert();

create or replace function public.count_members()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then update public.communities set member_count = member_count + 1 where id = new.community_id;
  else update public.communities set member_count = greatest(member_count - 1, 0) where id = old.community_id; end if;
  return null;
end $$;
drop trigger if exists members_count on public.community_members;
create trigger members_count after insert or delete on public.community_members
  for each row execute function public.count_members();

-- At most 3 new communities per person per day (stops spam).
create or replace function public.limit_communities()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.communities where owner_id = new.owner_id and created_at > now() - interval '1 day') >= 3 then
    raise exception 'You can create up to 3 communities a day. Please try again tomorrow.';
  end if;
  return new;
end $$;
drop trigger if exists communities_rate_limit on public.communities;
create trigger communities_rate_limit before insert on public.communities
  for each row execute function public.limit_communities();

-- 3) Ideas can belong to a community. Only members can post there; owner/mods can remove posts.
alter table public.ideas add column if not exists community_id uuid references public.communities(id) on delete cascade;
create index if not exists ideas_community_created_idx on public.ideas (community_id, created_at desc);

drop policy if exists "post ideas after accepting terms" on public.ideas;
create policy "post ideas after accepting terms" on public.ideas
  for insert to authenticated
  with check (author_id = auth.uid() and public.can_post()
              and (community_id is null or public.is_community_member(community_id)));

drop policy if exists "author or admin deletes idea" on public.ideas;
create policy "author or admin deletes idea" on public.ideas
  for delete to authenticated
  using (author_id = auth.uid() or public.is_admin()
         or (community_id is not null and public.is_community_mod(community_id)));

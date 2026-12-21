-- =============================================================================
-- Migration 0006: feed_pulse_motion
-- Run once in Supabase > SQL Editor. It keeps all data. Running it twice is refused. Never edit it after it has run anywhere.
-- =============================================================================
do $$ begin
  if to_regclass('public.schema_migrations') is null then
    raise exception 'Run the earlier migrations first: this database has no migration log yet (run supabase/adopt-baseline.sql once).';
  end if;
  if not exists (select 1 from public.schema_migrations where version = '0005') then
    raise exception 'Run the earlier migrations first: this database is not at 0005 yet.';
  end if;
  if exists (select 1 from public.schema_migrations where version = '0006') then
    raise exception 'Migration 0006 was already applied. Nothing was changed.';
  end if;
end $$;

-- DEDRO Pulse + Motion: new post formats, short video, polls, creator follows, watch signals, post visibility, replies.
-- Nothing is dropped. Existing posts become format 'update'. Money is not involved.

-- ---- 1. Posts: format, title, tags, video, cover, visibility, poll ----
alter table public.posts
  add column format      text not null default 'update' check (format in ('update','video','story','article','knowledge','poll','compare','discussion','infographic','showcase','opportunity','intel')),
  add column title       text not null default '' check (char_length(title) <= 120),
  add column tags        text[] not null default '{}' check (cardinality(tags) <= 5),
  add column video_path  text check (video_path is null or (char_length(video_path) <= 300 and video_path !~ '\.\.')),
  add column cover_path  text check (cover_path is null or (char_length(cover_path) <= 300 and cover_path !~ '\.\.')),
  add column duration_s  smallint check (duration_s is null or duration_s between 1 and 60),
  add column visibility  text not null default 'public' check (visibility in ('public','connections')),
  add column poll_options text[] check (poll_options is null or cardinality(poll_options) between 2 and 4),
  add column view_count  integer not null default 0 check (view_count >= 0),
  add column held        boolean not null default false,
  add column edited_at   timestamptz,
  add constraint posts_video_needs_file check ((format = 'video') = (video_path is not null)),
  add constraint posts_poll_needs_options check ((format in ('poll','compare')) = (poll_options is not null)),
  add constraint posts_compare_is_two check (format <> 'compare' or cardinality(poll_options) = 2);
create index posts_format_created on public.posts (format, created_at desc);

-- Personalising the feed from what you WATCH is opt-in (off by default). Likes, saves and follows are always used.
alter table public.profiles add column feed_personalise boolean not null default false;

-- Can the signed-in person see this post? (public, their own, a connection's "connections only" post, or admin; held posts only to author/admin)
create function public.can_see_post(p_post uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.posts x where x.id = p_post and (
      x.author_id = auth.uid() or public.is_admin() or (
        not x.held and (x.visibility = 'public' or exists (
          select 1 from public.connections k where k.status = 'accepted'
            and ((k.requester_id = auth.uid() and k.addressee_id = x.author_id) or (k.addressee_id = auth.uid() and k.requester_id = x.author_id)))))));
$$;
revoke all on function public.can_see_post(uuid) from public, anon;
grant execute on function public.can_see_post(uuid) to authenticated;

drop policy "signed-in people read posts" on public.posts;
create policy "read posts you may see" on public.posts for select to authenticated using (
  author_id = auth.uid() or public.is_admin() or (not held and (visibility = 'public' or exists (
    select 1 from public.connections k where k.status = 'accepted'
      and ((k.requester_id = auth.uid() and k.addressee_id = posts.author_id) or (k.addressee_id = auth.uid() and k.requester_id = posts.author_id))))));
create policy "edit your post" on public.posts for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());

-- Comments and reactions follow the post's visibility.
drop policy "read comments" on public.comments;
create policy "read comments on posts you may see" on public.comments for select to authenticated using (public.can_see_post(post_id));
drop policy "read reactions" on public.reactions;
create policy "read reactions on posts you may see" on public.reactions for select to authenticated using (public.can_see_post(post_id));

-- Checks on every new or edited post: tags, poll text, and that the files really are yours and really exist.
create function public.guard_post() returns trigger
language plpgsql security definer set search_path = public, storage as $$
declare t text;
begin
  if tg_op = 'INSERT' then
    if not public.is_trusted() then
      new.view_count := 0; new.held := false; new.edited_at := null;
      if new.video_path is not null and ((storage.foldername(new.video_path))[1] is distinct from new.author_id::text
         or not exists (select 1 from storage.objects o where o.bucket_id = 'motion-media' and o.name = new.video_path)) then raise exception 'bad_video'; end if;
      if new.cover_path is not null and ((storage.foldername(new.cover_path))[1] is distinct from new.author_id::text
         or not exists (select 1 from storage.objects o where o.bucket_id = 'public-media' and o.name = new.cover_path)) then raise exception 'bad_cover'; end if;
    end if;
  else
    if not public.is_trusted() then
      if new.author_id is distinct from old.author_id or new.company_id is distinct from old.company_id or new.created_at is distinct from old.created_at
         or new.format is distinct from old.format or new.video_path is distinct from old.video_path or new.quote_of is distinct from old.quote_of
         or new.poll_options is distinct from old.poll_options or new.duration_s is distinct from old.duration_s
         or (new.view_count is distinct from old.view_count and coalesce(current_setting('dedro.post_counter', true), '') <> 'on')
         or (new.held is distinct from old.held and coalesce(current_setting('dedro.post_counter', true), '') <> 'on') then
        raise exception 'not allowed';
      end if;
      if new.cover_path is distinct from old.cover_path and new.cover_path is not null and ((storage.foldername(new.cover_path))[1] is distinct from new.author_id::text
         or not exists (select 1 from storage.objects o where o.bucket_id = 'public-media' and o.name = new.cover_path)) then raise exception 'bad_cover'; end if;
      if new.body is distinct from old.body or new.title is distinct from old.title or new.tags is distinct from old.tags or new.visibility is distinct from old.visibility
         or new.cover_path is distinct from old.cover_path or new.topic is distinct from old.topic or new.image_paths is distinct from old.image_paths then new.edited_at := now(); end if;
    end if;
  end if;
  foreach t in array new.tags loop
    if t !~ '^[a-z0-9_]{2,24}$' then raise exception 'bad_tag'; end if;
  end loop;
  if new.poll_options is not null then
    foreach t in array new.poll_options loop
      if char_length(btrim(t)) not between 1 and 60 then raise exception 'bad_poll'; end if;
    end loop;
  end if;
  return new;
end $$;
create trigger posts_guard before insert or update on public.posts for each row execute function public.guard_post();

-- ---- 2. Video storage: its own bucket, 40 MB per file, only your own folder ----
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('motion-media', 'motion-media', true, 41943040, array['video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set public = true, file_size_limit = 41943040, allowed_mime_types = array['video/mp4','video/webm','video/quicktime'];
create policy "dedro: upload videos into your own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'motion-media' and (storage.foldername(name))[1] = auth.uid()::text and name !~ '\.\.' and not public.is_guest());
create policy "dedro: delete your own videos" on storage.objects for delete to authenticated
  using (bucket_id = 'motion-media' and (storage.foldername(name))[1] = auth.uid()::text);

-- Real files cannot be deleted from SQL, so a deleted post queues its files; the owner's app removes them (same system as resumes).
alter table public.file_cleanup drop constraint file_cleanup_bucket_check;
alter table public.file_cleanup add constraint file_cleanup_bucket_check check (bucket in ('private-docs','motion-media','public-media'));
create function public.post_files_gone() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.video_path is not null then insert into public.file_cleanup (bucket, path, owner_id) values ('motion-media', old.video_path, old.author_id) on conflict (path) do nothing; end if;
  if old.cover_path is not null then insert into public.file_cleanup (bucket, path, owner_id) values ('public-media', old.cover_path, old.author_id) on conflict (path) do nothing; end if;
  return old;
end $$;
create trigger posts_files_gone after delete on public.posts for each row execute function public.post_files_gone();

-- Account deletion also clears the video folder.
create or replace function public.delete_my_account() returns text
language plpgsql security definer set search_path = public, auth, storage as $$
begin
  if auth.uid() is null then return 'sign_in_required'; end if;
  delete from storage.objects where bucket_id in ('public-media', 'private-docs', 'motion-media') and name like auth.uid()::text || '/%';
  delete from auth.users where id = auth.uid();
  return 'ok';
end $$;

-- ---- 3. Follow creators ----
create table public.creator_follows (
  follower_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  creator_id  uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (follower_id, creator_id),
  check (follower_id <> creator_id)
);
alter table public.creator_follows enable row level security;
create policy "see who you follow" on public.creator_follows for select to authenticated using (follower_id = auth.uid());
create policy "follow a creator" on public.creator_follows for insert to authenticated with check (follower_id = auth.uid());
create policy "unfollow a creator" on public.creator_follows for delete to authenticated using (follower_id = auth.uid());
revoke all on public.creator_follows from anon;
create trigger creator_follows_rate before insert on public.creator_follows for each row execute function public.rate_limit('follower_id', '100', '1 day');
create function public.creator_follower_count(p_creator uuid) returns integer
language sql stable security definer set search_path = public as $$ select count(*)::int from public.creator_follows where creator_id = p_creator $$;
revoke all on function public.creator_follower_count(uuid) from public, anon;
grant execute on function public.creator_follower_count(uuid) to authenticated;

-- ---- 4. Watching: one row per person per post per day. Watch TIME is kept only when the person opted in to personalising. ----
create table public.post_views (
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  day        date not null default (now() at time zone 'Asia/Kolkata')::date,
  watched_ms integer not null default 0 check (watched_ms between 0 and 3600000),
  completed  boolean not null default false,
  primary key (post_id, user_id, day)
);
create index on public.post_views (user_id, day desc);
alter table public.post_views enable row level security;
create policy "see your own views" on public.post_views for select to authenticated using (user_id = auth.uid());
revoke all on public.post_views from anon;
revoke insert, update on public.post_views from authenticated;

-- Called by the app when someone watches or opens a post. Never counts the author's own views. Guests do not log anything.
create function public.log_view(p_post uuid, p_ms integer default 0, p_done boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); author uuid; opted boolean; first boolean; ms integer := least(greatest(coalesce(p_ms, 0), 0), 3600000);
begin
  if me is null or public.is_guest() or not public.can_see_post(p_post) then return; end if;
  select author_id into author from public.posts where id = p_post;
  if author is null or author = me then return; end if;
  select coalesce(feed_personalise, false) into opted from public.profiles where id = me;
  first := not exists (select 1 from public.post_views where post_id = p_post and user_id = me);
  insert into public.post_views (post_id, user_id, watched_ms, completed) values (p_post, me, case when opted then ms else 0 end, opted and coalesce(p_done, false))
    on conflict (post_id, user_id, day) do update set watched_ms = greatest(public.post_views.watched_ms, excluded.watched_ms), completed = public.post_views.completed or excluded.completed;
  if first then
    perform set_config('dedro.post_counter', 'on', true);
    update public.posts set view_count = view_count + 1 where id = p_post;
    perform set_config('dedro.post_counter', 'off', true);
  end if;
end $$;
revoke all on function public.log_view(uuid, integer, boolean) from public, anon;
grant execute on function public.log_view(uuid, integer, boolean) to authenticated;

-- ---- 5. Polls (and "compare" posts): one vote each, results are only totals ----
create table public.poll_votes (
  post_id    uuid not null references public.posts(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  option_idx smallint not null check (option_idx between 0 and 3),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.poll_votes enable row level security;
create policy "see your own vote" on public.poll_votes for select to authenticated using (user_id = auth.uid());
revoke all on public.poll_votes from anon;
revoke insert, update on public.poll_votes from authenticated;

create function public.poll_results(p_post uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare n int; counts jsonb; total int; mine smallint;
begin
  if auth.uid() is null or not public.can_see_post(p_post) then return null; end if;
  select cardinality(poll_options) into n from public.posts where id = p_post;
  if n is null then return null; end if;
  select coalesce(jsonb_agg(coalesce(v.c, 0) order by g.i), '[]'::jsonb) into counts
    from generate_series(0, n - 1) g(i) left join (select option_idx, count(*)::int c from public.poll_votes where post_id = p_post group by 1) v on v.option_idx = g.i;
  select count(*)::int into total from public.poll_votes where post_id = p_post;
  select option_idx into mine from public.poll_votes where post_id = p_post and user_id = auth.uid();
  return jsonb_build_object('counts', counts, 'total', total, 'mine', mine);
end $$;
revoke all on function public.poll_results(uuid) from public, anon;
grant execute on function public.poll_results(uuid) to authenticated;

create function public.vote_poll(p_post uuid, p_option integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null or public.is_guest() then raise exception 'sign_in_required'; end if;
  if not public.can_see_post(p_post) then raise exception 'not allowed'; end if;
  select cardinality(poll_options) into n from public.posts where id = p_post;
  if n is null or p_option is null or p_option < 0 or p_option >= n then raise exception 'bad_option'; end if;
  insert into public.poll_votes (post_id, user_id, option_idx) values (p_post, auth.uid(), p_option) on conflict do nothing;
  return public.poll_results(p_post);
end $$;
revoke all on function public.vote_poll(uuid, integer) from public, anon;
grant execute on function public.vote_poll(uuid, integer) to authenticated;

-- ---- 6. Replies (one level) and the post author can remove comments under their own post ----
alter table public.comments add column parent_id uuid references public.comments(id) on delete cascade;
create function public.guard_comment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.parent_id is not null and not exists (select 1 from public.comments p where p.id = new.parent_id and p.post_id = new.post_id and p.parent_id is null) then
    raise exception 'bad_reply';
  end if;
  if not public.is_trusted() and not public.can_see_post(new.post_id) then raise exception 'not allowed'; end if;
  return new;
end $$;
create trigger comments_guard before insert on public.comments for each row execute function public.guard_comment();
create policy "post author removes comments" on public.comments for delete to authenticated
  using (exists (select 1 from public.posts x where x.id = comments.post_id and x.author_id = auth.uid()));

-- ---- 7. Moderation: three different people reporting a post holds it for admin review ----
create function public.hold_reported_post() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.target_type = 'post' and (select count(distinct reporter_id) from public.reports where target_type = 'post' and target_id = new.target_id and status = 'open') >= 3 then
    perform set_config('dedro.post_counter', 'on', true);
    update public.posts set held = true where id = new.target_id;
    perform set_config('dedro.post_counter', 'off', true);
  end if;
  return new;
end $$;
create trigger reports_hold_post after insert on public.reports for each row execute function public.hold_reported_post();
create function public.admin_release_post(p_post uuid) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  perform set_config('dedro.post_counter', 'on', true);
  update public.posts set held = false where id = p_post;
  perform set_config('dedro.post_counter', 'off', true);
  update public.reports set status = 'resolved' where target_type = 'post' and target_id = p_post;
  return 'ok';
end $$;
revoke all on function public.admin_release_post(uuid) from public, anon;
grant execute on function public.admin_release_post(uuid) to authenticated;

-- ---- 8. Creator analytics: only for your own posts ----
create function public.my_post_stats() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign_in_required'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'post_id', x.id, 'views', x.view_count,
      'likes', (select count(*) from public.reactions r where r.post_id = x.id),
      'comments', (select count(*) from public.comments c where c.post_id = x.id),
      'saves', (select count(*) from public.bookmarks b where b.post_id = x.id),
      'votes', (select count(*) from public.poll_votes v where v.post_id = x.id),
      'avg_watch_s', (select round(avg(watched_ms) / 1000.0, 1) from public.post_views w where w.post_id = x.id and w.watched_ms > 0),
      'completions', (select count(*) from public.post_views w where w.post_id = x.id and w.completed)
    ) order by x.created_at desc) from (select * from public.posts where author_id = auth.uid() order by created_at desc limit 100) x), '[]'::jsonb);
end $$;
revoke all on function public.my_post_stats() from public, anon;
grant execute on function public.my_post_stats() to authenticated;

-- ---- 9. Guests stay read-only on every new table ----
do $$ declare t text; begin
  for t in select unnest(array['creator_follows','post_views','poll_votes']) loop
    execute format('create policy "guests are read-only (insert)" on public.%I as restrictive for insert to authenticated with check (not public.is_guest())', t);
    execute format('create policy "guests are read-only (update)" on public.%I as restrictive for update to authenticated using (not public.is_guest())', t);
    execute format('create policy "guests are read-only (delete)" on public.%I as restrictive for delete to authenticated using (not public.is_guest())', t);
  end loop;
end $$;

-- ---- 10. Clean-up: watch rows older than 90 days are removed with the other old data ----
create or replace function public.purge_old_data() returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare g int; n int; t int; s int; v int;
begin
  if not public.is_trusted() then raise exception 'not allowed'; end if;
  delete from auth.users where is_anonymous and coalesce(last_sign_in_at, created_at) < now() - interval '30 days';
  get diagnostics g = row_count;
  delete from public.notifications where read_at is not null and created_at < now() - interval '180 days';
  get diagnostics n = row_count;
  delete from public.support_tickets where status = 'closed' and created_at < now() - interval '365 days';
  get diagnostics t = row_count;
  delete from public.screen_time_daily where day < (now() at time zone 'Asia/Kolkata')::date - 60;
  get diagnostics s = row_count;
  delete from public.post_views where day < (now() at time zone 'Asia/Kolkata')::date - 90;
  get diagnostics v = row_count;
  return jsonb_build_object('old_guest_accounts', g, 'old_read_notifications', n, 'old_closed_tickets', t, 'old_screen_time_days', s, 'old_watch_rows', v);
end $$;


-- ---- keep these last two lines ----
notify pgrst, 'reload schema';
insert into public.schema_migrations (version, name) values ('0006', 'feed_pulse_motion');

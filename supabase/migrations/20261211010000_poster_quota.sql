-- AI Poster fair use: Premium members only, 10 posters per month (image generation costs real money).
create table if not exists public.poster_usage (
  user_id uuid not null references public.profiles(id) on delete cascade,
  month   date not null default date_trunc('month', current_date)::date,
  n       int  not null default 0,
  primary key (user_id, month)
);
alter table public.poster_usage enable row level security;   -- no policies: only the function below can write

create or replace function public.use_poster_quota()
returns text language plpgsql security definer set search_path = public as $$
declare v int; ok boolean;
begin
  if auth.uid() is null then return 'sign_in_required'; end if;
  select coalesce(is_premium, false) or role = 'admin' into ok from public.profiles where id = auth.uid();
  if not coalesce(ok, false) then return 'premium_required'; end if;
  insert into public.poster_usage as u (user_id, month, n) values (auth.uid(), date_trunc('month', current_date)::date, 1)
  on conflict (user_id, month) do update set n = u.n + 1 where u.n < 10
  returning u.n into v;
  return case when v is null then 'monthly_limit' else 'ok' end;
end $$;
revoke all on function public.use_poster_quota() from public, anon;
grant execute on function public.use_poster_quota() to authenticated;

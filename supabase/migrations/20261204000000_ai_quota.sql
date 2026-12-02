-- AI Mode fair use: 20 questions per person per day (protects the free Gemini quota).
create table if not exists public.ai_usage (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day     date not null default current_date,
  n       int  not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;   -- no policies: only the function below can write

create or replace function public.use_ai_quota()
returns boolean language plpgsql security definer set search_path = public as $$
declare v int;
begin
  if auth.uid() is null then return false; end if;
  insert into public.ai_usage as u (user_id, day, n) values (auth.uid(), current_date, 1)
  on conflict (user_id, day) do update set n = u.n + 1 where u.n < 20
  returning u.n into v;
  return v is not null;
end $$;
revoke all on function public.use_ai_quota() from public, anon;
grant execute on function public.use_ai_quota() to authenticated;

-- Social links on a profile (X, Instagram, LinkedIn). Safe to run twice.
alter table public.profiles add column if not exists social_links jsonb not null default '{}'::jsonb;

create or replace function public.valid_social_links(j jsonb) returns boolean
language plpgsql immutable as $$
declare k text; v text;
begin
  if jsonb_typeof(j) <> 'object' then return false; end if;
  for k, v in select key, value #>> '{}' from jsonb_each(j) loop
    if jsonb_typeof(j -> k) <> 'string' then return false; end if;
    if k = 'x' and v !~ '^https://(www\.)?(x|twitter)\.com/[A-Za-z0-9_./?=&%-]{1,100}$' then return false; end if;
    if k = 'instagram' and v !~ '^https://(www\.)?instagram\.com/[A-Za-z0-9_./?=&%-]{1,100}$' then return false; end if;
    if k = 'linkedin' and v !~ '^https://([a-z]{2,3}\.)?linkedin\.com/[A-Za-z0-9_./?=&%-]{1,100}$' then return false; end if;
    if k not in ('x','instagram','linkedin') then return false; end if;
  end loop;
  return true;
end $$;

alter table public.profiles drop constraint if exists profiles_social_links_ok;
alter table public.profiles add constraint profiles_social_links_ok check (public.valid_social_links(social_links));

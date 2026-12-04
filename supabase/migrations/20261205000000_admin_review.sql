-- Admin review of companies: optional note + the owner is told the result.

alter table public.companies add column if not exists review_note text default '' check (char_length(review_note) <= 300);

-- Only admins/trusted roles may change status, verified, owner or review_note.
create or replace function public.guard_company_admin_fields()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if not public.is_trusted() then
      new.status := 'pending';
      new.verified := false;
      new.review_note := '';
    end if;
  elsif (new.status is distinct from old.status or new.verified is distinct from old.verified
         or new.owner_id is distinct from old.owner_id or new.review_note is distinct from old.review_note)
        and not public.is_trusted() then
    raise exception 'Only an admin can change status, verification, ownership or review notes';
  end if;
  return new;
end $$;

-- Tell the owner when their company is approved or rejected.
create or replace function public.on_company_reviewed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status in ('approved','rejected') then
    perform public.notify(
      new.owner_id, 'company_review',
      case when new.status = 'approved' then 'Your company is approved' else 'Your company was not approved' end,
      case when new.status = 'approved' then new.name || ' is now visible to everyone on DEDRO.'
           else new.name || ': ' || coalesce(nullif(new.review_note, ''), 'please review your details and register again.') end,
      'companies', new.id);
  end if;
  return new;
end $$;

drop trigger if exists n_company_review on public.companies;
create trigger n_company_review after update on public.companies
  for each row execute function public.on_company_reviewed();

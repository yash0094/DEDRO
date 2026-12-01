-- Speed basics: index every column we filter, join or sort by.
-- Idempotent: safe to run more than once.
create index if not exists posts_company_created_idx   on public.posts (company_id, created_at desc);
create index if not exists posts_author_created_idx    on public.posts (author_id, created_at desc);
create index if not exists follows_company_idx         on public.follows (company_id);
create index if not exists interests_company_created_idx on public.investment_interests (company_id, created_at desc);
create index if not exists interests_user_idx          on public.investment_interests (user_id);
create index if not exists investments_user_idx        on public.investments (user_id);
create index if not exists investments_company_idx     on public.investments (company_id);
create index if not exists jobs_company_idx            on public.jobs (company_id);
create index if not exists jobs_open_created_idx       on public.jobs (created_at desc) where is_open;
create index if not exists applications_job_idx        on public.job_applications (job_id);
create index if not exists applications_applicant_idx  on public.job_applications (applicant_id);
create index if not exists bookings_event_idx          on public.event_bookings (event_id);
create index if not exists bookings_user_idx           on public.event_bookings (user_id);
create index if not exists pitches_user_idx            on public.pitches (user_id);
create index if not exists connections_requester_idx   on public.connections (requester_id);
create index if not exists connections_addressee_idx   on public.connections (addressee_id);
create index if not exists tickets_user_idx            on public.support_tickets (user_id);
create index if not exists events_starts_idx           on public.events (starts_at);
create index if not exists companies_status_created_idx on public.companies (status, created_at desc);

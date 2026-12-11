-- DEMO DATA for the beta. Run once in the Supabase SQL Editor. Everything is marked is_demo so it can be removed in one go
-- with supabase/demo/remove_demo.sql. Needs at least one admin account (yours) to own the demo companies.
alter table public.companies add column if not exists is_demo boolean not null default false;

do $$
declare adm uuid; c1 uuid; c2 uuid; c3 uuid; c4 uuid;
begin
  select id into adm from public.profiles where role = 'admin' order by created_at limit 1;
  if adm is null then raise exception 'No admin account found. Make your own account admin first.'; end if;
  if exists (select 1 from public.companies where is_demo) then raise notice 'Demo data already there. Run remove_demo.sql first to reset.'; return; end if;

  insert into public.companies (owner_id, name, tagline, short_description, description, location, established_year, status, verified, is_demo, lat, lng)
  values (adm, 'Demo: Gottigere Chai Point', 'Fresh chai, fast service', 'A demo tea stall near Gottigere. Not a real business.',
          'Demo company for testing DEDRO. Shows how a local food business looks on the app.', 'Gottigere, Bengaluru', 2022, 'approved', true, true, 12.8570, 77.5810)
  returning id into c1;
  insert into public.companies (owner_id, name, tagline, short_description, description, location, established_year, status, verified, is_demo, lat, lng)
  values (adm, 'Demo: Bannerghatta Print Hub', 'Posters, cards and flyers', 'A demo print and design shop. Not a real business.',
          'Demo company for testing DEDRO. Shows how a service business posts jobs and offers.', 'Bannerghatta Road, Bengaluru', 2020, 'approved', true, true, 12.8800, 77.5970)
  returning id into c2;
  insert into public.companies (owner_id, name, tagline, short_description, description, location, established_year, status, verified, is_demo, lat, lng)
  values (adm, 'Demo: Campus Cart Startup', 'Groceries to hostels', 'A demo student startup. Not a real business.',
          'Demo company for testing DEDRO. Shows a small venture looking for early helpers.', 'Arekere, Bengaluru', 2025, 'approved', false, true, 12.8900, 77.6090)
  returning id into c3;
  insert into public.companies (owner_id, name, tagline, short_description, description, location, established_year, status, verified, is_demo, lat, lng)
  values (adm, 'Demo: Green Bowl Cafe', 'Healthy bowls for students', 'A demo cafe. Not a real business.',
          'Demo company for testing DEDRO. Shows a cafe that hires part-time staff and runs offers.', 'JP Nagar, Bengaluru', 2023, 'approved', true, true, 12.9060, 77.5850)
  returning id into c4;

  insert into public.jobs (company_id, title, description, work_mode, stipend, working_hours, location, category) values
   (c1, 'Weekend counter helper', 'Demo job. Help at the counter on Saturdays and Sundays. Training given on day one.', 'onsite', '₹300 / day', '6 hours', 'Gottigere', 'day_to_day'),
   (c2, 'Social media poster designer', 'Demo job. Make 3 posters a week for our shop using Canva. Share your work samples.', 'remote', '₹3,000 / month', '5 hours / week', 'Remote', 'marketing'),
   (c2, 'Bill and stock entry', 'Demo job. Enter daily bills and stock in a spreadsheet. Basic Excel needed.', 'hybrid', '₹4,000 / month', '2 hours / day', 'Bannerghatta Road', 'accounting'),
   (c3, 'Hostel delivery partner', 'Demo job. Deliver grocery orders inside college hostels in the evening.', 'onsite', '₹250 / day', '3 hours', 'Arekere', 'day_to_day'),
   (c4, 'Instagram content helper', 'Demo job. Shoot and edit 2 short reels a week for the cafe.', 'remote', '₹2,500 / month', '4 hours / week', 'Remote', 'marketing');

  -- demo posts have no photo yet: image_path starts with "demo:" and the app draws a coloured card from the caption
  insert into public.posts (company_id, author_id, image_path, caption, label) values
   (c1, adm, 'demo:1', 'Buy 2 chai, get 1 free this weekend for students with ID.', 'sponsored'),
   (c2, adm, 'demo:2', 'Hiring a poster designer. Apply in Work & Earn.', 'business_update'),
   (c3, adm, 'demo:3', 'We are building hostel grocery delivery. Looking for early helpers and feedback.', 'venture'),
   (c4, adm, 'demo:4', 'New Green Bowl menu starts Monday. Student combo at ₹99.', 'announcement'),
   (c1, adm, 'demo:2', 'Now open till 9 pm on weekdays.', 'announcement');
end $$;

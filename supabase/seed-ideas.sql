-- DEDRO starter content: discussion ideas (not startup pitches) posted as YOU.
-- Run once in the Supabase SQL Editor AFTER schema.sql. Safe to run again (it skips what exists).
-- Author = the first admin; if there is no admin yet, the earliest account.
do $$
declare
  me uuid := coalesce((select id from public.profiles where role = 'admin' order by created_at limit 1),
                      (select id from public.profiles order by created_at limit 1));
  cafe uuid; mdq uuid;
begin
  if me is null then raise exception 'Sign in to the app once first, then run this again.'; end if;

  -- Communities
  insert into public.communities (created_by, name, description) values
    (me, 'Cafe Galleria Ideas', 'Ideas and open questions about cafes, comfort spaces and private clubs. Just ideas to discuss, no pitches.'),
    (me, 'Modern Day Quant', 'Trading journey, backtesting and learning in public. Ideas and discussion only, not financial advice.')
  on conflict (name) do nothing;
  select id into cafe from public.communities where name = 'Cafe Galleria Ideas';
  select id into mdq  from public.communities where name = 'Modern Day Quant';
  insert into public.community_members (community_id, user_id) values (cafe, me), (mdq, me) on conflict do nothing;

  -- Community threads
  if not exists (select 1 from public.threads where community_id = cafe) then
    insert into public.threads (community_id, author_id, title, body) values
      (cafe, me, 'Comfort over coffee?', 'What if a cafe sold the room, not the cup? Books, a snooker table, free wifi and quiet corners. If that is why people come, what should the coffee price actually pay for?'),
      (cafe, me, 'What makes a cafe workable for 4 hours?', 'My list: free wifi, a plug point at every seat, quiet corners, no pressure to keep ordering. What would you add, and what would you remove?'),
      (cafe, me, 'Royal old-style or modern minimal?', 'Royal, old ethnic coffee-shop styling or clean modern minimal. Which one pulls you in, and why?'),
      (cafe, me, 'Would you trust a members club inside a cafe?', 'Idea: members pay a fee and part of it backs small startups. What would make you trust a club like that, and what would put you off?');
  end if;
  if not exists (select 1 from public.threads where community_id = mdq) then
    insert into public.threads (community_id, author_id, title, body) values
      (mdq, me, 'Should a public trading journal show every loss?', 'I document my trading journey day by day. Is a journal useful only if it shows losses in full detail too, or does that turn it into noise?'),
      (mdq, me, 'How do you test a strategy before trusting it?', 'Simple rules, tick data, a fixed risk-to-reward. What do beginners usually miss when they backtest?'),
      (mdq, me, 'Prop firm challenges: discipline test or expensive trap?', 'Share what you have seen. Ideas only, not financial advice.'),
      (mdq, me, 'Short videos or long videos for learning markets?', 'Which one actually teaches you something, and which one just entertains?');
  end if;

  -- Feed posts
  if not exists (select 1 from public.posts where author_id = me and body like 'Idea to discuss:%') then
    insert into public.posts (author_id, topic, body) values
      (me, 'general',  'Idea to discuss: a cafe that sells comfort, not coffee. If the room, the books and a snooker table are why people come, what should the coffee price pay for? Join the Cafe Galleria Ideas community.'),
      (me, 'business', 'Idea to discuss: a members club inside a cafe, where part of the fee helps fund small startups. What would make you trust it, and what would put you off?'),
      (me, 'general',  'Idea to discuss: what does a cafe need so you can work there for 4 hours? Free wifi, a plug at every seat, quiet corners. What would you add?'),
      (me, 'opportunity', 'Idea to discuss: one app for a cafe and its club, with a daily bill count, membership tiers and premium access. What would you actually use every week?'),
      (me, 'finance',  'Idea to discuss: should a public trading journal show every loss in full? I am documenting my trading journey on Modern Day Quant. Ideas only, not financial advice.'),
      (me, 'finance',  'Idea to discuss: how do you backtest a strategy before trusting it with real money? Share what beginners usually miss. Not financial advice.'),
      (me, 'network',  'Idea to discuss: short videos or long videos for learning about markets? Which one actually teaches you something?');
  end if;
end $$;

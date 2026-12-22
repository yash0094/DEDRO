// Phase 1 of the ecosystem plan (migration 0016): group chats, replies, reactions, polls, files, message search, reports of chat messages,
// private communities and company channels. Run: cd supabase/tests && node exchange.mjs
import { db, U, as, q, val, S, ok, blocked } from './harness.mjs';

U.d = '00000000-0000-0000-0000-00000000000d'; U.e = '00000000-0000-0000-0000-00000000000e';
for (const k of ['d', 'e']) await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [U[k], `${k}@x.test`, { full_name: `User ${k.toUpperCase()}` }]);
const one = (who, sql) => as(who, async () => { const r = await q(sql); return r.length ? Object.values(r[0])[0] : null; });
const rows = (who, sql) => as(who, () => q(sql));
const why = async (who, sql) => { try { await as(who, () => q(sql)); return 'allowed'; } catch (e) { return e.message; } };
const connect = async (x, y) => { await db.exec('alter table public.connections disable trigger user'); await db.query(`insert into public.connections (requester_id, addressee_id, status) values ($1, $2, 'accepted')`, [U[x], U[y]]); await db.exec('alter table public.connections enable trigger user'); };
for (const [x, y] of [['a', 'b'], ['a', 'c'], ['a', 'd'], ['b', 'c'], ['b', 'd']]) await connect(x, y);
const upload = async (who, name) => { const path = `${U[who]}/chat/${name}`; await as(who, () => q(`insert into storage.objects (bucket_id, name, metadata) values ('chat-files', $1, '{"size": 1200}')`, [path])); return path; };

// ---------------- 1. one-to-one messages: replies, files, nothing changes afterwards
const m1 = await one('b', `insert into public.messages (recipient_id, body) values ('${U.a}', 'Hello A') returning id`);
const m2 = await one('a', `insert into public.messages (recipient_id, body, reply_to) values ('${U.b}', 'Hello B', '${m1}') returning id`);
ok('a reply to a message in the same chat', !!m2);
const m3 = await one('c', `insert into public.messages (recipient_id, body) values ('${U.a}', 'From C') returning id`);
ok('a reply cannot point into another chat', (await why('b', `insert into public.messages (recipient_id, body, reply_to) values ('${U.a}', 'x', '${m3}')`)).includes('not_found'));
const f1 = await upload('a', 'plan.pdf');
const m4 = await one('a', `insert into public.messages (recipient_id, body, file_path, file_kind, file_name, file_size) values ('${U.b}', '', '${f1}', 'file', 'plan.pdf', 1200) returning id`);
ok('a message can be only a file', !!m4);
ok('an empty message without a file is refused', (await why('a', `insert into public.messages (recipient_id, body) values ('${U.b}', '  ')`)) !== 'allowed');
ok('a file that was never uploaded is refused', (await why('a', `insert into public.messages (recipient_id, body, file_path, file_kind) values ('${U.b}', 'x', '${U.a}/chat/ghost.pdf', 'file')`)).includes('file_missing'));
const fb = await upload('b', 'theirs.pdf');
ok("someone else's file is refused", (await why('a', `insert into public.messages (recipient_id, body, file_path, file_kind) values ('${U.b}', 'x', '${fb}', 'file')`)).includes('file_missing'));
await blocked('nobody uploads into another folder', () => as('a', () => q(`insert into storage.objects (bucket_id, name) values ('chat-files', '${U.b}/chat/x.pdf')`)));
ok('the other person opens the file', (await rows('b', `select name from storage.objects where name='${f1}'`)).length === 1);
ok('a third person cannot', (await rows('c', `select name from storage.objects where name='${f1}'`)).length === 0);
await blocked('the text cannot be changed afterwards', () => as('a', () => q(`update public.messages set body='Changed' where id='${m2}'`)).then((r) => { if (!r.length) throw new Error('no row'); }));
ok('the reader can still mark it read', (await rows('b', `update public.messages set read_at=now() where id='${m2}' returning id`)).length === 1);
await blocked('the reader cannot swap the file', () => as('b', () => q(`update public.messages set read_at=now(), file_name='other.pdf' where id='${m4}'`)));
await as('a', () => q(`delete from public.messages where id='${m4}'`));
ok('a deleted message puts its file on the clean-up list', Number(await val(`select count(*) from public.file_cleanup where path='${f1}' and bucket='chat-files'`)) === 1);
{ const f2 = await upload('a', 'photo.jpg'); await as('a', () => q(`insert into public.messages (recipient_id, body, file_path, file_kind) values ('${U.d}', '', '${f2}', 'image')`));
  ok('the chat list says "Photo"', (await rows('a', `select body from public.my_chats() where peer='${U.d}'`))[0]?.body === 'Photo'); }

// ---------------- 2. groups: who may start, add, write, read
ok('a guest cannot start a group', (await why('g', `select public.create_group('Guests', array['${U.a}']::uuid[])`)) !== 'allowed');
ok('only people you are connected with', (await why('a', `select public.create_group('Strangers', array['${U.e}']::uuid[])`)).includes('not_connected'));
ok('a group needs at least one other person', (await why('a', `select public.create_group('Alone', array[]::uuid[])`)).includes('pick_people'));
const g = await one('a', `select public.create_group('Founders circle', array['${U.b}', '${U.c}']::uuid[], 'For founders')`);
ok('a group is started', !!g);
ok('the people added are told', Number(await val(`select count(*) from public.notifications where user_id in ('${U.b}', '${U.c}') and title like 'User A added you to Founders circle'`)) === 2);
ok('members see the group and each other', (await rows('b', `select id from public.conversations where id='${g}'`)).length === 1 && (await rows('b', `select user_id from public.conversation_members where conversation_id='${g}'`)).length === 3);
ok('others see nothing', (await rows('d', `select id from public.conversations where id='${g}'`)).length === 0 && (await rows('d', `select user_id from public.conversation_members where conversation_id='${g}'`)).length === 0);
const gm1 = await one('b', `insert into public.group_messages (conversation_id, body) values ('${g}', 'Morning all') returning id`);
ok('a member writes', !!gm1);
ok('a member reads', (await rows('c', `select id from public.group_messages where id='${gm1}'`)).length === 1);
ok('an outsider cannot read', (await rows('d', `select id from public.group_messages where conversation_id='${g}'`)).length === 0);
ok('an outsider cannot write', (await why('d', `insert into public.group_messages (conversation_id, body) values ('${g}', 'Let me in')`)) !== 'allowed');
ok('nobody writes as somebody else', (await why('b', `insert into public.group_messages (conversation_id, body, sender_id) values ('${g}', 'Who am I', '${U.c}')`)) !== 'allowed');
await blocked('nobody writes "system" lines or polls by hand', () => as('b', () => q(`insert into public.group_messages (conversation_id, body, kind) values ('${g}', 'x', 'system')`)));
await blocked('a group message cannot be changed afterwards', () => as('b', () => q(`update public.group_messages set body='Edited' where id='${gm1}'`)).then((r) => { if (!r.length) throw new Error('no row'); }));
ok('a reply inside the group', !!(await one('c', `insert into public.group_messages (conversation_id, body, reply_to) values ('${g}', 'Morning', '${gm1}') returning id`)));
ok('a reply cannot point into another chat', (await why('c', `insert into public.group_messages (conversation_id, body, reply_to) values ('${g}', 'x', '${m1}')`)) !== 'allowed');

// settings and roles
ok('a member cannot rename the group', (await rows('b', `update public.conversations set title='Mine now' where id='${g}' returning id`)).length === 0);
ok('the owner can', (await rows('a', `update public.conversations set title='Founders', only_admins_post=true where id='${g}' returning id`)).length === 1);
ok('"only admins write": a member is refused', (await why('b', `insert into public.group_messages (conversation_id, body) values ('${g}', 'Can I?')`)).includes('admins_only'));
ok('the owner still writes', !!(await one('a', `insert into public.group_messages (conversation_id, body) values ('${g}', 'Announcement') returning id`)));
await as('a', () => q(`update public.conversations set only_admins_post=false where id='${g}'`));
await blocked('nobody changes who started it', () => as('a', () => q(`update public.conversations set created_by='${U.b}' where id='${g}'`)));
ok('a member cannot add people', (await why('b', `select public.add_group_members('${g}', array['${U.d}']::uuid[])`)).includes('not allowed'));
ok('the owner adds a connection', Number(await one('a', `select public.add_group_members('${g}', array['${U.d}']::uuid[])`)) === 1);
ok('not someone they are not connected with', (await why('a', `select public.add_group_members('${g}', array['${U.e}']::uuid[])`)).includes('not_connected'));
await blocked('a member cannot make themselves admin', () => as('b', () => q(`update public.conversation_members set role='admin' where conversation_id='${g}' and user_id='${U.b}'`)));
ok('only the owner gives roles', (await one('b', `select public.set_group_role('${g}', '${U.c}', 'admin')`)) === 'not allowed' && (await one('a', `select public.set_group_role('${g}', '${U.b}', 'admin')`)) === 'ok');
ok('an admin removes a member', (await one('b', `select public.remove_group_member('${g}', '${U.d}')`)) === 'ok');
ok('an admin cannot remove the owner', (await one('b', `select public.remove_group_member('${g}', '${U.a}')`)) === 'not allowed');
ok('a removed person reads nothing any more', (await rows('d', `select id from public.group_messages where conversation_id='${g}'`)).length === 0);

// unread, muting, blocking
const before = (await rows('c', `select unread from public.my_groups() where id='${g}'`))[0];
ok('the list counts what you have not read', Number(before?.unread) >= 2);
await as('c', () => q(`update public.conversation_members set last_read_at=now(), muted=true where conversation_id='${g}' and user_id='${U.c}'`));
ok('reading sets it back to zero', Number((await rows('c', `select unread from public.my_groups() where id='${g}'`))[0].unread) === 0);
await as('b', () => q(`insert into public.blocks (blocked_id) values ('${U.c}')`));
ok("people you blocked are hidden in groups", (await rows('b', `select id from public.group_messages where conversation_id='${g}' and sender_id='${U.c}'`)).length === 0);
await as('b', () => q(`delete from public.blocks where blocked_id='${U.c}'`));

// ---------------- 3. reactions
ok('a member reacts', (await rows('c', `insert into public.chat_reactions (group_message_id, emoji) values ('${gm1}', '👍') returning id`)).length === 1);
await blocked('the same reaction twice', () => as('c', () => q(`insert into public.chat_reactions (group_message_id, emoji) values ('${gm1}', '👍')`)));
await blocked('an outsider cannot react', () => as('d', () => q(`insert into public.chat_reactions (group_message_id, emoji) values ('${gm1}', '❤️')`)));
await blocked('only the six reactions', () => as('c', () => q(`insert into public.chat_reactions (group_message_id, emoji) values ('${gm1}', '💩')`)));
ok('a reaction in a one-to-one chat', (await rows('b', `insert into public.chat_reactions (dm_id, emoji) values ('${m2}', '🎉') returning id`)).length === 1);
await blocked('not by a third person', () => as('c', () => q(`insert into public.chat_reactions (dm_id, emoji) values ('${m2}', '🎉')`)));
ok('outsiders do not see reactions', (await rows('d', `select id from public.chat_reactions where group_message_id='${gm1}'`)).length === 0);

// ---------------- 4. polls
ok('a poll needs a question and two answers', (await why('b', `select public.send_chat_poll('${g}', 'Lunch?', array['Yes'])`)).includes('poll_incomplete'));
const poll = await one('b', `select public.send_chat_poll('${g}', 'Where do we meet?', array['Office', 'Cafe', 'Online'])`);
ok('a poll is sent', !!poll);
ok('a member votes', (await one('c', `select public.vote_chat_poll('${poll}', array[1])`)) === 'ok');
ok('one answer only, unless the poll allows more', (await one('c', `select public.vote_chat_poll('${poll}', array[0, 1])`)) === 'one_answer');
ok('changing your vote replaces it', (await one('c', `select public.vote_chat_poll('${poll}', array[2])`)) === 'ok' && Number(await val(`select count(*) from public.chat_poll_votes where message_id='${poll}' and user_id='${U.c}'`)) === 1);
ok('an outsider cannot vote', (await one('d', `select public.vote_chat_poll('${poll}', array[0])`)) === 'not_found');
ok('an answer that does not exist', (await why('a', `select public.vote_chat_poll('${poll}', array[7])`)) !== 'allowed');
await blocked('nobody writes votes by hand', () => as('a', () => q(`insert into public.chat_poll_votes (message_id, option) values ('${poll}', 0)`)));
await db.query(`update public.chat_polls set closes_at = now() - interval '1 minute' where message_id = $1`, [poll]);
ok('a closed poll takes no votes', (await one('a', `select public.vote_chat_poll('${poll}', array[0])`)) === 'poll_closed');
const multi = await one('a', `select public.send_chat_poll('${g}', 'Which days work?', array['Mon', 'Tue', 'Wed'], true)`);
ok('a poll with several answers', (await one('b', `select public.vote_chat_poll('${multi}', array[0, 2])`)) === 'ok');

// ---------------- 5. files in groups
const gf = await upload('b', 'deck.pdf');
await as('b', () => q(`insert into public.group_messages (conversation_id, body, file_path, file_kind, file_name, file_size) values ('${g}', 'Deck', '${gf}', 'file', 'deck.pdf', 1200)`));
ok('members open the file', (await rows('c', `select name from storage.objects where name='${gf}'`)).length === 1);
ok('a removed member cannot', (await rows('d', `select name from storage.objects where name='${gf}'`)).length === 0);
const voice = await upload('c', 'voice.webm');
ok('a voice message', !!(await one('c', `insert into public.group_messages (conversation_id, file_path, file_kind, file_seconds, file_size) values ('${g}', '${voice}', 'voice', 12, 1200) returning id`)));
ok('the list says "Voice message"', (await rows('a', `select last_body from public.my_groups() where id='${g}'`))[0].last_body === 'Voice message');

// ---------------- 6. search your messages
const found = await rows('a', `select kind, body from public.search_my_messages('morning')`);
ok('search finds group messages you can read', found.some((x) => x.kind === 'group' && x.body === 'Morning all'));
ok('search finds one-to-one messages', (await rows('a', `select kind from public.search_my_messages('hello')`)).filter((x) => x.kind === 'person').length === 2);
ok('a removed member finds nothing from the group', (await rows('d', `select kind from public.search_my_messages('morning')`)).length === 0);
ok('% is an ordinary letter', (await rows('a', `select kind from public.search_my_messages('%%')`)).length === 0);
ok('search by file name', (await rows('c', `select kind from public.search_my_messages('deck.pdf')`)).length === 1);

// ---------------- 7. reports of chat messages
ok('reporting copies the words for the team', (await one('c', `insert into public.reports (target_type, target_id, reason) values ('message', '${gm1}', 'Spam in the group') returning excerpt`)) === 'Morning all');
ok('nobody reports a message they cannot read', (await why('d', `insert into public.reports (target_type, target_id, reason) values ('message', '${gm1}', 'Guessing ids')`)).includes('not_found'));
ok('nobody makes up the copied words', (await one('c', `insert into public.reports (target_type, target_id, reason, excerpt) values ('profile', '${U.b}', 'Fake profile', 'invented words') returning excerpt`)) === '');
const rep = await val(`select id from public.reports where target_id='${gm1}'`);
ok('admins read the copy, not the chat', (await rows('admin', `select excerpt from public.reports where id='${rep}'`))[0].excerpt === 'Morning all' && (await rows('admin', `select id from public.group_messages where id='${gm1}'`)).length === 0);
ok('only an admin removes a reported message', (await one('b', `select public.admin_remove_reported_message('${rep}')`)) === 'not allowed' && (await one('admin', `select public.admin_remove_reported_message('${rep}')`)) === 'ok');
ok('it is gone and the report is closed', Number(await val(`select count(*) from public.group_messages where id='${gm1}'`)) === 0 && (await val(`select status from public.reports where id='${rep}'`)) === 'resolved');

// ---------------- 8. leaving, owners and limits
ok('the owner leaves, the admin becomes owner', (await one('a', `select public.leave_group('${g}')`)) === 'ok' && (await val(`select role from public.conversation_members where conversation_id='${g}' and user_id='${U.b}'`)) === 'owner');
ok('the one who left sees nothing', (await rows('a', `select id from public.conversations where id='${g}'`)).length === 0);
{ const l = (await rows('b', `select last_body, last_sender from public.my_groups() where id='${g}'`))[0]; ok('the list shows "… left" as a group line, without a sender name', /left$/.test(l.last_body) && l.last_sender === null); }
const small = await one('d', `select public.create_group('Two of us', array['${U.b}']::uuid[])`);
await as('b', () => q(`select public.leave_group('${small}')`)); await as('d', () => q(`select public.leave_group('${small}')`));
ok('the last one out deletes the group', Number(await val(`select count(*) from public.conversations where id='${small}'`)) === 0);
for (let i = 0; i < 4; i++) await as('a', () => q(`select public.create_group('Group ${i}', array['${U.b}']::uuid[])`));
ok('the free plan starts 5 groups', (await why('a', `select public.create_group('One too many', array['${U.b}']::uuid[])`)).includes('plan_limit:group_chats:5'));

// ---------------- 9. private communities
const pc = await one('a', `insert into public.communities (name, description, visibility, topic) values ('Quiet founders', 'Only members read', 'private', 'Retail') returning id`);
await as('a', () => q(`insert into public.community_members (community_id) values ('${pc}')`));
const t1 = await one('a', `insert into public.threads (community_id, title, body) values ('${pc}', 'Members only', 'Hello members') returning id`);
ok('everybody sees that it exists', (await rows('b', `select name, topic from public.communities where id='${pc}'`))[0]?.topic === 'Retail');
ok('outsiders read no discussions', (await rows('b', `select id from public.threads where community_id='${pc}'`)).length === 0);
ok('outsiders see no member list', (await rows('b', `select user_id from public.community_members where community_id='${pc}'`)).length === 0);
await blocked('nobody joins a private one directly', () => as('b', () => q(`insert into public.community_members (community_id) values ('${pc}')`)));
ok('asking to join', (await rows('b', `insert into public.community_requests (community_id, note) values ('${pc}', 'I run a shop') returning user_id`)).length === 1);
ok('the owner is told', Number(await val(`select count(*) from public.notifications where user_id='${U.a}' and title='User B asks to join Quiet founders'`)) === 1);
ok('others do not see the request', (await rows('c', `select user_id from public.community_requests where community_id='${pc}'`)).length === 0);
ok('only the owner or a moderator answers', (await one('c', `select public.answer_join_request('${pc}', '${U.b}', true)`)) === 'not allowed' && (await one('a', `select public.answer_join_request('${pc}', '${U.b}', true)`)) === 'ok');
ok('after yes: the discussions open', (await rows('b', `select id from public.threads where id='${t1}'`)).length === 1);
const pub = await one('c', `insert into public.communities (name, description) values ('Open bakers', 'Everyone welcome') returning id`);
await blocked('no requests for a public community', () => as('b', () => q(`insert into public.community_requests (community_id) values ('${pub}')`)));
ok('public communities work as before', (await rows('b', `insert into public.community_members (community_id) values ('${pub}') returning user_id`)).length === 1 && (await rows('d', `select id from public.communities where id='${pub}'`)).length === 1);
ok('moderators of DEDRO can still read a private community (for reports)', (await rows('admin', `select id from public.threads where community_id='${pc}'`)).length === 1);

// ---------------- 10. company channels
const co = await one('c', `insert into public.companies (name, industry) values ('Roast House', 'Food') returning id`);
ok('a company must be approved first', (await why('c', `select public.create_company_channel('${co}')`)).includes('company_not_approved'));
await db.query(`update public.companies set status='approved' where id=$1`, [co]);
ok('only its team makes the channel', (await why('a', `select public.create_company_channel('${co}')`)).includes('not allowed'));
const ch = await one('c', `select public.create_company_channel('${co}')`);
ok('the owner makes it, once', !!ch && (await one('c', `select public.create_company_channel('${co}')`)) === ch && (await val(`select name from public.communities where id='${ch}'`)) === 'Roast House Channel');
ok('a channel does not count as your community', Number(await val(`select public.plan_used('${U.c}', 'communities')`)) === 1);
await blocked('nobody turns a community into a channel by hand', () => as('c', () => q(`update public.communities set company_id='${co}' where id='${pub}'`)).then((r) => { if (!r.length) throw new Error('no row'); }));
ok('nobody makes a channel with a plain insert', (await one('a', `insert into public.communities (name, company_id) values ('Fake channel', '${co}') returning company_id`)) === null);
await as('a', () => q(`insert into public.community_members (community_id) values ('${ch}')`));
ok('a follower cannot start a discussion in a channel', (await why('a', `insert into public.threads (community_id, title, body) values ('${ch}', 'Mine', 'Hi')`)) !== 'allowed');
const news = await one('c', `insert into public.threads (community_id, title, body) values ('${ch}', 'New single origin', 'In shops on Monday') returning id`);
ok('the company starts one, followers are told', !!news && Number(await val(`select count(*) from public.notifications where user_id='${U.a}' and title like 'Roast House Channel:%'`)) === 1);
ok('followers reply', !!(await one('a', `insert into public.threads (community_id, parent_id, body) values ('${ch}', '${news}', 'Can I order online?') returning id`)));

// ---------------- 11. the rest of DEDRO is untouched by guests
for (const t of ['conversations', 'group_messages', 'chat_reactions', 'community_requests']) ok(`guests cannot write ${t}`, (await why('g', `insert into public.${t} default values`)) !== 'allowed');
ok('the export of your data includes your group messages', JSON.stringify(await one('c', `select public.export_my_data()`)).includes('group_messages.sender_id'));

console.log(`exchange: ${S.pass} passed, ${S.fail} failed`);
process.exit(S.fail ? 1 : 0);

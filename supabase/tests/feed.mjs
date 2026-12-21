// DEDRO feed tests (migration 0006): formats, video rules, visibility, polls, views, follows, replies, moderation, analytics.
// Run: cd supabase/tests && node feed.mjs
import { db, U, as, q, val, S, ok, blocked } from './harness.mjs';

const post = (who, cols, vals) => as(who, () => val(`insert into public.posts (${cols}) values (${vals}) returning id`));
const vid = async (who, path) => db.query(`insert into storage.objects (bucket_id, name) values ('motion-media', '${path}')`);

// --- formats and basic checks
const upd = await post('b', 'body', `'hello'`);
ok('old-style post becomes format update', (await val(`select format from public.posts where id='${upd}'`)) === 'update');
await blocked('unknown format refused', () => post('b', 'body, format', `'x','tiktok'`));
await blocked('bad tag refused', () => post('b', 'body, tags', `'x', array['Bad Tag']`));
await blocked('more than 5 tags refused', () => post('b', 'body, tags', `'x', array['aa','bb','cc','dd','ee','ff']`));
await blocked('title over 120 refused', () => post('b', 'body, title', `'x', '${'t'.repeat(121)}'`));
await blocked('video format without a file refused', () => post('b', 'body, format', `'x','video'`));

// --- video rules
await vid('b', `${U.b}/v1.mp4`); await vid('a', `${U.a}/v2.mp4`);
const v = await post('b', 'body, format, video_path, duration_s', `'clip','video','${U.b}/v1.mp4', 30`);
ok('own existing video accepted', !!v);
await blocked("someone else's video path refused", () => post('b', 'body, format, video_path, duration_s', `'x','video','${U.a}/v2.mp4', 30`));
await blocked('video file that does not exist refused', () => post('b', 'body, format, video_path, duration_s', `'x','video','${U.b}/nope.mp4', 30`));
await blocked('over 60 s duration refused', () => post('b', 'body, format, video_path, duration_s', `'x','video','${U.b}/v1.mp4', 90`));
await blocked('path with .. refused', () => post('b', 'body, format, video_path', `'x','video','${U.b}/../x.mp4'`));
await blocked('guest cannot post', () => post('g', 'body', `'hi'`));
await blocked('guest cannot upload video', () => as('g', () => q(`insert into storage.objects (bucket_id, name) values ('motion-media', '${U.g}/g.mp4')`)));
await blocked('cannot upload into another folder', () => as('a', () => q(`insert into storage.objects (bucket_id, name) values ('motion-media', '${U.b}/x.mp4')`)));
ok('video bucket limit is 40 MB', Number(await val(`select file_size_limit from storage.buckets where id='motion-media'`)) === 41943040);
ok('video bucket allows only video types', JSON.stringify(await val(`select allowed_mime_types from storage.buckets where id='motion-media'`)) === JSON.stringify(['video/mp4', 'video/webm', 'video/quicktime']));

// --- cannot fake counters or change format
await blocked('cannot set view_count on edit', () => as('b', () => q(`update public.posts set view_count=999 where id='${v}'`)));
await blocked('cannot change format', () => as('b', () => q(`update public.posts set format='update' where id='${v}'`)));
await blocked('cannot swap the video', () => as('b', () => q(`update public.posts set video_path='${U.b}/other.mp4' where id='${v}'`)));
await blocked('someone else cannot edit my post', () => as('a', async () => { const r = await q(`update public.posts set body='hacked' where id='${v}' returning id`); if (!r.length) throw new Error('0'); }));
await as('b', () => q(`update public.posts set body='clip v2', title='T' where id='${v}'`));
ok('edit sets edited_at', (await val(`select edited_at is not null from public.posts where id='${v}'`)) === true);

// --- visibility: connections only
const co = await post('b', 'body, visibility', `'private-ish','connections'`);
ok('author sees own', (await as('b', () => q(`select id from public.posts where id='${co}'`))).length === 1);
ok('stranger does not see connections-only post', (await as('c', () => q(`select id from public.posts where id='${co}'`))).length === 0);
const cn = await as('a', () => val(`insert into public.connections (addressee_id) values ('${U.b}') returning id`));
await as('b', () => q(`update public.connections set status='accepted' where id='${cn}'`));
ok('connection sees it', (await as('a', () => q(`select id from public.posts where id='${co}'`))).length === 1);
await as('a', () => q(`insert into public.comments (post_id, body) values ('${co}', 'hi')`));
await blocked('stranger cannot comment on it', () => as('c', () => q(`insert into public.comments (post_id, body) values ('${co}', 'hi')`)));
ok('stranger cannot read its comments', (await as('c', () => q(`select id from public.comments where post_id='${co}'`))).length === 0);
ok('admin sees it', (await as('admin', () => q(`select id from public.posts where id='${co}'`))).length === 1);

// --- polls
const pl = await post('b', 'body, format, poll_options', `'Which?','poll',array['A','B','C']`);
await blocked('poll with 1 option refused', () => post('b', 'body, format, poll_options', `'x','poll',array['A']`));
await blocked('compare needs exactly 2', () => post('b', 'body, format, poll_options', `'x','compare',array['A','B','C']`));
await blocked('non-poll with options refused', () => post('b', 'body, poll_options', `'x',array['A','B']`));
const r1 = await as('c', () => val(`select public.vote_poll('${pl}', 1)`));
ok('vote counted', r1.total === 1 && r1.counts[1] === 1 && r1.mine === 1);
const r2 = await as('c', () => val(`select public.vote_poll('${pl}', 2)`));
ok('second vote does not change the first', r2.total === 1 && r2.mine === 1);
await blocked('bad option refused', () => as('a', () => q(`select public.vote_poll('${pl}', 7)`)));
await blocked('guest cannot vote', () => as('g', () => q(`select public.vote_poll('${pl}', 0)`)));
await blocked('anon cannot read results', () => as('anon', () => q(`select public.poll_results('${pl}')`)));
await blocked('cannot write votes directly', () => as('a', () => q(`insert into public.poll_votes (post_id, option_idx) values ('${pl}', 0)`)));
ok('cannot read other votes', (await as('a', () => q(`select * from public.poll_votes`))).length === 0);

// --- views
await as('a', () => q(`select public.log_view('${v}', 12000, true)`));
await as('a', () => q(`select public.log_view('${v}', 15000, true)`));
ok('same person counts once', (await val(`select view_count from public.posts where id='${v}'`)) === 1);
await as('b', () => q(`select public.log_view('${v}', 1000, true)`));
ok("author's own view not counted", (await val(`select view_count from public.posts where id='${v}'`)) === 1);
ok('watch time NOT stored without opt-in', (await val(`select watched_ms from public.post_views where user_id='${U.a}' and post_id='${v}'`)) === 0);
await as('c', () => q(`update public.profiles set feed_personalise=true where id='${U.c}'`));
await as('c', () => q(`select public.log_view('${v}', 20000, true)`));
ok('watch time stored after opt-in', (await val(`select watched_ms from public.post_views where user_id='${U.c}' and post_id='${v}'`)) === 20000);
await as('g', () => q(`select public.log_view('${v}', 1, false)`));
ok('guest views not logged', (await val(`select count(*)::int from public.post_views where user_id='${U.g}'`)) === 0);
await blocked('cannot insert views directly', () => as('a', () => q(`insert into public.post_views (post_id, watched_ms) values ('${v}', 1)`)));
ok('cannot see others views', (await as('a', () => q(`select * from public.post_views where user_id='${U.c}'`))).length === 0);
await as('c', () => q(`select public.log_view('${co}', 1, false)`));
ok('cannot log a view on a post you cannot see', (await val(`select view_count from public.posts where id='${co}'`)) === 0);

// --- follows
await as('a', () => q(`insert into public.creator_follows (creator_id) values ('${U.b}')`));
ok('follower count is a number', (await as('c', () => val(`select public.creator_follower_count('${U.b}')`))) === 1);
ok('others cannot list who follows', (await as('c', () => q(`select * from public.creator_follows`))).length === 0);
await blocked('cannot follow yourself', () => as('a', () => q(`insert into public.creator_follows (creator_id) values ('${U.a}')`)));
await blocked('guest cannot follow', () => as('g', () => q(`insert into public.creator_follows (creator_id) values ('${U.b}')`)));
await blocked('cannot follow as someone else', () => as('c', () => q(`insert into public.creator_follows (follower_id, creator_id) values ('${U.a}','${U.b}')`)));

// --- replies and comment moderation
const c1 = await as('c', () => val(`insert into public.comments (post_id, body) values ('${v}', 'top') returning id`));
await as('a', () => q(`insert into public.comments (post_id, body, parent_id) values ('${v}', 'reply', '${c1}')`));
const rep = await as('a', () => val(`select id from public.comments where parent_id='${c1}'`));
await blocked('reply to a reply refused', () => as('c', () => q(`insert into public.comments (post_id, body, parent_id) values ('${v}', 'deep', '${rep}')`)));
await blocked('reply across posts refused', () => as('c', () => q(`insert into public.comments (post_id, body, parent_id) values ('${upd}', 'x', '${c1}')`)));
await as('b', () => q(`delete from public.comments where id='${c1}'`));
ok('post author removed a comment (replies go too)', (await val(`select count(*)::int from public.comments where post_id='${v}'`)) === 0);
await as('a', () => q(`insert into public.comments (post_id, body) values ('${v}', 'mine')`));
ok('a stranger cannot delete someone else comment', (await as('c', () => q(`delete from public.comments where post_id='${v}' returning id`))).length === 0);

// --- reports hold a post after 3 different people
const rp = await post('b', 'body', `'spammy'`);
await as('a', () => q(`insert into public.reports (target_type, target_id, reason) values ('post','${rp}','spam')`));
await as('c', () => q(`insert into public.reports (target_type, target_id, reason) values ('post','${rp}','spam')`));
ok('2 reports do not hold it', (await as('a', () => q(`select id from public.posts where id='${rp}'`))).length === 1);
await as('admin', () => q(`insert into public.reports (target_type, target_id, reason) values ('post','${rp}','spam')`));
ok('3 reports hold it: others no longer see it', (await as('a', () => q(`select id from public.posts where id='${rp}'`))).length === 0);
ok('author still sees it', (await as('b', () => q(`select id from public.posts where id='${rp}'`))).length === 1);
await blocked('author cannot unhold own post', () => as('b', () => q(`update public.posts set held=false where id='${rp}'`)));
await blocked('author cannot release it', () => as('b', () => q(`select public.admin_release_post('${rp}')`)));
await as('admin', () => q(`select public.admin_release_post('${rp}')`));
ok('admin release shows it again', (await as('a', () => q(`select id from public.posts where id='${rp}'`))).length === 1);

// --- analytics only for me
const st = await as('b', () => val(`select public.my_post_stats()`));
const mine = st.find((x) => x.post_id === v);
ok('creator stats show views, comments, completions', mine && mine.views === 2 && mine.completions >= 1);
ok("other person's stats do not include my posts", (await as('a', () => val(`select public.my_post_stats()`))).every((x) => x.post_id !== v));
await blocked('anon has no stats', () => as('anon', () => q(`select public.my_post_stats()`)));

// --- deleting a post queues its files
await as('b', () => q(`delete from public.posts where id='${v}'`));
ok('deleted video is queued for clean-up', (await val(`select count(*)::int from public.file_cleanup where bucket='motion-media' and path='${U.b}/v1.mp4'`)) === 1);

// --- account export includes the new tables, purge works
ok('export includes follows', JSON.stringify(await as('a', () => val(`select public.export_my_data()`))).includes('creator_follows'));
ok('admin clean-up reports watch rows', 'old_watch_rows' in (await as('admin', () => val(`select public.purge_old_data()`))));
ok('anon has no access to new tables', await (async () => { for (const t of ['creator_follows','post_views','poll_votes']) { try { await as('anon', () => q(`select * from public.${t}`)); return false; } catch { } } return true; })());
console.log(`feed: ${S.pass} passed, ${S.fail} failed`); process.exit(S.fail ? 1 : 0);

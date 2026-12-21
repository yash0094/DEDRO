// DEDRO VAULT / CIRCLE / CORE / CREDO tests (migration 0007): SIP plans, profile highlights, exact profile counts.
// Run: cd supabase/tests && node vault.mjs
import { db, U, as, q, val, S, ok, blocked } from './harness.mjs';

// ---- SIP plans
const sip = (who, name = 'Index fund', amt = 5000, extra = '') => as(who, () => val(`insert into public.sip_plans (name, amount ${extra ? ',' + extra.split('=')[0] : ''}) values ('${name}', ${amt} ${extra ? ',' + extra.split('=')[1] : ''}) returning id`));
const s1 = await sip('b');
ok('own SIP plan created', !!s1);
ok('owner reads own plan', (await as('b', () => q(`select * from public.sip_plans`))).length === 1);
ok('other people cannot read it', (await as('a', () => q(`select * from public.sip_plans`))).length === 0);
ok('guest cannot read it', (await as('g', () => q(`select * from public.sip_plans`))).length === 0);
await blocked('zero amount refused', () => sip('b', 'Zero', 0));
await blocked('negative amount refused', () => sip('b', 'Neg', -5));
await blocked('day 31 refused', () => sip('b', 'Late', 100, 'day_of_month=31'));
await blocked('day 0 refused', () => sip('b', 'Early', 100, 'day_of_month=0'));
await blocked('name too short refused', () => sip('b', 'x'));
await blocked('guest cannot create a plan', () => sip('g'));
await blocked('anon cannot create a plan', () => sip('anon'));
await blocked("cannot edit someone else's plan", () => as('a', async () => { const r = await q(`update public.sip_plans set amount=1 where id='${s1}' returning id`); if (!r.length) throw new Error('0 rows'); }));
await blocked("cannot delete someone else's plan", () => as('a', async () => { const r = await q(`delete from public.sip_plans where id='${s1}' returning id`); if (!r.length) throw new Error('0 rows'); }));
await blocked('cannot hand a plan to someone else', () => as('b', () => q(`update public.sip_plans set user_id='${U.a}' where id='${s1}'`)));
await as('b', () => q(`update public.sip_plans set active=false where id='${s1}'`));
ok('owner can pause a plan', (await val(`select active from public.sip_plans where id='${s1}'`)) === false);
// a contribution is a normal investment tagged with the plan
await as('b', () => q(`insert into public.investments (name, amount, invested_on, sip_id, category) values ('Index fund', 5000, current_date, '${s1}', 'Mutual fund')`));
ok('contribution recorded against the plan', Number(await val(`select count(*) from public.investments where sip_id='${s1}'`)) === 1);
await blocked("cannot tag an investment with someone else's plan", () => as('a', () => q(`insert into public.investments (name, amount, invested_on, sip_id) values ('X', 10, current_date, '${s1}')`)));
for (let i = 0; i < 20; i++) await sip('c', 'Plan number ' + i);
await blocked('more than 20 plans refused', () => sip('c', 'One too many'));
await as('b', () => q(`delete from public.sip_plans where id='${s1}'`));
ok('deleting a plan keeps its recorded investments', Number(await val(`select count(*) from public.investments where user_id='${U.b}'`)) === 1);
ok('anon has no access to SIP plans', await (async () => { try { await as('anon', () => q(`select * from public.sip_plans`)); return false; } catch { return true; } })());

// ---- Highlights
const hl = (who, title, cover = 'null') => as(who, () => val(`insert into public.highlights (title, cover_path) values ('${title}', ${cover}) returning id`));
const h1 = await hl('b', 'Projects');
ok('highlight created', !!h1);
ok('visitor can see a highlight', (await as('a', () => q(`select * from public.highlights where user_id='${U.b}'`))).length === 1);
ok('guest can see a highlight', (await as('g', () => q(`select * from public.highlights where user_id='${U.b}'`))).length === 1);
await blocked('empty title refused', () => hl('b', '   '));
await blocked('title over 24 refused', () => hl('b', 'x'.repeat(25)));
await blocked('guest cannot create', () => hl('g', 'Mine'));
await blocked('cover in another folder refused', () => hl('b', 'Cover', `'${U.a}/c.jpg'`));
ok('cover in own folder accepted', !!(await hl('b', 'Business', `'${U.b}/c.jpg'`)));
await blocked("cannot rename someone else's highlight", () => as('a', async () => { const r = await q(`update public.highlights set title='Hacked' where id='${h1}' returning id`); if (!r.length) throw new Error('0 rows'); }));
await blocked("cannot delete someone else's highlight", () => as('a', async () => { const r = await q(`delete from public.highlights where id='${h1}' returning id`); if (!r.length) throw new Error('0 rows'); }));
await as('b', () => q(`update public.highlights set title='Projects 2' where id='${h1}'`));
ok('owner can rename', (await val(`select title from public.highlights where id='${h1}'`)) === 'Projects 2');
const it = (who, h, cap, img = 'null') => as(who, () => val(`insert into public.highlight_items (highlight_id, caption, image_path) values ('${h}', '${cap}', ${img}) returning id`));
ok('item added', !!(await it('b', h1, 'First launch')));
ok('visitor sees items', (await as('a', () => q(`select * from public.highlight_items where highlight_id='${h1}'`))).length === 1);
await blocked("cannot add to someone else's highlight", () => it('a', h1, 'Sneaky'));
await blocked('item with nothing in it refused', () => it('b', h1, ''));
await blocked('image from another folder refused', () => it('b', h1, 'pic', `'${U.a}/p.jpg'`));
ok('image from own folder accepted', !!(await it('b', h1, 'pic', `'${U.b}/p.jpg'`)));
for (let i = 0; i < 28; i++) await it('b', h1, 'item ' + i);
await blocked('more than 30 items refused', () => it('b', h1, 'too many'));
for (let i = 0; i < 10; i++) await hl('b', 'H' + i);
await blocked('more than 12 highlights refused', () => hl('b', 'Thirteen'));
await blocked('anon cannot read highlights', () => as('anon', () => q(`select * from public.highlights`)));
// a blocked person stops seeing them
await hl('c', 'Cs highlight');
await as('b', () => q(`insert into public.blocks (blocked_id) values ('${U.c}')`));
ok('someone you blocked has no highlights shown to you', (await as('b', () => q(`select * from public.highlights where user_id='${U.c}'`))).length === 0);
await as('b', () => q(`delete from public.highlights where id='${h1}'`));
ok('deleting a highlight removes its items', Number(await val(`select count(*) from public.highlight_items where highlight_id='${h1}'`)) === 0);

// ---- Profile counts
const cnt = (viewer, target) => as(viewer, () => val(`select public.profile_counts('${target}')`));
const k0 = await cnt('a', U.a);
ok('fresh profile counts are zero', k0.posts === 0 && k0.connected === 0 && k0.network === 0);
await as('a', () => q(`insert into public.connections (addressee_id) values ('${U.b}')`));
ok('pending request does not count as connected', (await cnt('a', U.a)).connected === 0);
await as('b', () => q(`update public.connections set status='declined' where requester_id='${U.a}'`));
ok('declined does not count', (await cnt('a', U.a)).connected === 0 && (await cnt('a', U.a)).network === 0);
await as('b', () => q(`update public.connections set status='accepted' where requester_id='${U.a}'`));
ok('accepted counts for both sides', (await cnt('a', U.a)).connected === 1 && (await cnt('b', U.b)).connected === 1);
ok('network includes connections', (await cnt('a', U.a)).network === 1);
// followers of the person's companies join the network but are not "connected"
const co = await as('a', () => val(`insert into public.companies (name, tagline, status) values ('Acme Co','x','approved') returning id`).catch(() => null));
if (co) {
  await db.query(`insert into public.follows (user_id, company_id) values ('${U.c}', '${co}')`);
  const k = await cnt('a', U.a);
  ok('a follower joins the network', k.network === 2);
  ok('a follower is not connected', k.connected === 1);
  await db.query(`insert into public.follows (user_id, company_id) values ('${U.b}', '${co}')`);
  ok('a person who is both connected and a follower counts once', (await cnt('a', U.a)).network === 2);
} else { ok('company setup for the follower test', false); }
// posts count
await as('a', () => q(`insert into public.posts (body) values ('one'), ('two')`));
await as('a', () => q(`insert into public.posts (body, visibility) values ('mine only for connections','connections')`));
ok('owner counts every published post', (await cnt('a', U.a)).posts === 3);
ok('stranger counts only public posts', (await cnt('c', U.a)).posts === 2);
ok('connected person counts all', (await cnt('b', U.a)).posts === 3);
await db.query(`update public.posts set held=true where body='one'`);
ok('a held post is not counted', (await cnt('b', U.a)).posts === 2);
ok('anon cannot call counts', await (async () => { try { await as('anon', () => q(`select public.profile_counts('${U.a}')`)); return false; } catch { return true; } })());

console.log(`vault: ${S.pass} passed, ${S.fail} failed`); process.exit(S.fail ? 1 : 0);

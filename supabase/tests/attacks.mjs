// DEDRO attack suite. Each attack is something a real attacker would try. "Defended" = the attack was refused or had no effect.
// Runs on a throw-away copy of the real schema (never on the live database). Run: cd supabase/tests && node attacks.mjs
import { db, U, S, as, q, val, openRound } from './harness.mjs';

const results = [];
async function attack(id, owasp, name, fn) {
  let defended = false, note = '';
  try { const r = await fn(); defended = r === true; if (r !== true && r !== false) note = String(r); } catch (e) { defended = false; note = 'TEST ERROR (not a real result): ' + String(e.message ?? e).slice(0, 80); }
  results.push({ id, owasp, name, defended, note });
  if (!defended) { S.fail++; console.log(`  !! NOT DEFENDED: #${id} ${name} ${note}`); } else S.pass++;
}
const refused = async (fn) => { try { await fn(); return false; } catch { return true; } };
const noRows = async (fn) => { try { return (await fn()).length === 0; } catch { return true; } };

// ---- Set-up: three people with wallets, one company, one job, one event --------------------------------------------------
await db.exec(`update public.profiles set username='user_c' where id='${U.c}'`);
for (const w of ['a', 'b', 'c']) await as(w, () => q(`select public.wallet_open('User ${w}')`));
for (const w of ['a', 'b']) await as(w, () => q(`select public.wallet_add(10000)`));
const co = await as('a', () => val(`insert into public.companies (name) values ('Alpha') returning id`));
await as('admin', () => q(`update public.companies set status='approved', verified=true where id='${co}'`));
await as('a', () => q(`insert into public.investments (name, category, invested_on, amount) values ('Secret holding','Equity','2026-01-01', 5000)`));
await as('a', () => q(`insert into public.support_tickets (subject, body) values ('private subject','private body here')`).catch(() => {}));

// ================= A01 BROKEN ACCESS CONTROL (reading and changing other people's things) =================
for (const [i, t] of [['wallets', 'user_id'], ['wallet_entries', 'user_id'], ['investments', 'user_id'], ['kyc_requests', 'user_id'], ['documents', 'user_id'], ['goals', 'user_id'], ['crm_contacts', 'user_id'], ['support_tickets', 'user_id'], ['ai_usage', 'user_id'], ['watchlist', 'user_id'], ['saved_jobs', 'user_id']].entries()) {
  await attack(i + 1, 'A01', `Read other people's rows in ${t[0]}`, async () => {
    try { const rows = await as('c', () => q(`select * from public.${t[0]} where ${t[1]} <> auth.uid()`)); return rows.length === 0; } catch { return true; }
  });
}
await attack(12, 'A01', 'Normal user reads the admin log', () => noRows(() => as('a', () => q(`select * from public.admin_log`))));
await attack(13, 'A01', 'Normal user calls admin wallet list', () => refused(() => as('a', () => q(`select * from public.admin_wallets()`))));
await attack(14, 'A01', 'Normal user freezes someone else\'s wallet', async () => (await as('a', () => val(`select public.admin_set_frozen('${U.b}', true, 'hack')`))) !== 'ok');
await attack(15, 'A01', 'Normal user resets someone else\'s wallet', async () => { const r = await as('a', () => val(`select public.admin_reset_wallet('${U.b}', 'hack')`)).catch(() => 'refused'); return r !== 'ok' && Number(await val(`select balance_paise from public.wallets where user_id='${U.b}'`)) > 0; });
await attack(16, 'A01', 'Edit another person\'s company', async () => (await as('b', () => q(`update public.companies set name='Hacked' where id='${co}' returning id`))).length === 0);
await attack(17, 'A01', 'Delete another person\'s company', async () => (await as('b', () => q(`delete from public.companies where id='${co}' returning id`))).length === 0);
await attack(18, 'A01', 'Forge a notification for someone else', () => refused(() => as('b', () => q(`insert into public.notifications (user_id, kind, title) values ('${U.a}', 'account', 'Your password expired, click here')`))));
await attack(19, 'A01', 'Call internal money functions directly (mint money)', async () => {
  for (const f of [`wallet_credit('${U.b}', 99999999, 'topup', 'x', 'x')`, `wallet_move('${U.a}', '${U.b}', 1, 'a', 'b', 'x')`, `wallet_hold('${U.a}', 1, 'a', 'b', 'x')`, `notify('${U.a}','account','spam','','')`]) {
    if (!(await refused(() => as('b', () => q(`select public.${f}`))))) return false;
  }
  return true;
});
await attack(20, 'A01', 'Signed-out visitor calls any function or reads any private table', async () => {
  const fns = await q(`select p.oid::regprocedure::text as sig from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prokind='f' and has_function_privilege('anon', p.oid, 'execute') and p.prorettype <> 'trigger'::regtype`);
  const tabs = await q(`select tablename from pg_tables where schemaname='public' and has_any_column_privilege('anon', (quote_ident(schemaname)||'.'||quote_ident(tablename))::regclass, 'select')`);
  const harmless = ['is_admin()', 'is_trusted()', 'is_guest()', 'wallet_limits()', 'site_status()',
    'grievance_contact()', 'status_ping()', 'public_status()', 'record_external_check(text,text,boolean,integer,text)', 'check_request()'];   // 0018: runs before every request, returns nothing   // 0016: the officer's published details, "is it up?", published incidents and uptime, and the outside checker (refused without its secret) // answer "no" / fixed numbers for a signed-out visitor; site_status only says whether DEDRO is in maintenance, and the note
  const cols = await q(`select column_name from information_schema.column_privileges where grantee='anon' and table_name='companies' and privilege_type='SELECT' order by 1`); if (cols.map((c) => c.column_name).join() !== 'city,id,industry,logo_path,name,status,tagline,verified') return 'anon reads company columns: ' + cols.map((c) => c.column_name).join();
  const extra = fns.map((f) => f.sig).filter((f) => !harmless.includes(f));
  return extra.length === 0 && tabs.map((t) => t.tablename).join() === 'companies' ? true : 'anon can run: ' + extra.join(', ') + ' / read: ' + tabs.map((t) => t.tablename).join();
});
await attack(21, 'A01', 'Guest (anonymous login) writes anywhere', async () => {
  const tabs = (await q(`select tablename from pg_tables where schemaname='public' and tablename not in ('profiles','notifications','support_tickets','schema_migrations')`)).map((t) => t.tablename);
  const pol = await q(`select tablename, count(*) c from pg_policies where schemaname='public' and permissive='RESTRICTIVE' and policyname like 'guests are read-only%' group by 1`);
  const have = new Set(pol.filter((p) => Number(p.c) === 3).map((p) => p.tablename));
  const missing = tabs.filter((t) => !have.has(t)); return missing.length === 0 ? true : 'no guest lock on: ' + missing.join();
});
await attack(22, 'A01', 'Guest uploads files into public storage (storage abuse)', async () => !(await as('g', async () => { try { await q(`insert into storage.objects (bucket_id, name) values ('public-media', '${U.g}/spam.png')`); return true; } catch { return false; } })));
await attack(23, 'A01', 'Path trick: upload into own folder but climb out with ../', async () => !(await as('b', async () => { try { await q(`insert into storage.objects (bucket_id, name) values ('public-media', '${U.b}/../${U.a}/evil.png')`); return true; } catch { return false; } })));
await attack(24, 'A01', 'Read another person\'s private document file', async () => { await db.query(`insert into storage.objects (bucket_id, name) values ('private-docs', '${U.a}/secret.pdf')`); return noRows(() => as('c', () => q(`select * from storage.objects where bucket_id='private-docs' and name='${U.a}/secret.pdf'`))); });
await attack(25, 'A01', 'Overwrite or delete another person\'s public file', async () => { await db.query(`insert into storage.objects (bucket_id, name) values ('public-media', '${U.a}/mine.png')`); return (await as('c', () => q(`delete from storage.objects where name='${U.a}/mine.png' returning id`))).length === 0; });

// ================= A04/A06 INSECURE DESIGN: privilege escalation and mass assignment =================
await attack(26, 'A04', 'Sign up with admin/plan claims hidden in the sign-up data', async () => {
  const id = '00000000-0000-0000-0000-0000000000f9';
  await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, 'evil@x.test', $2)`, [id, { full_name: 'Evil', role: 'admin', plan: 'pro', kyc_verified: true, terms_version: '2026-12', is_admin: true }]);
  const p = (await q(`select role, plan, kyc_verified, terms_version from public.profiles where id='${id}'`))[0];
  return p.role === 'user' && p.plan === 'free' && !p.kyc_verified && !p.terms_version;
});
await attack(27, 'A04', 'Give yourself admin, Pro, verified-investor or "terms accepted" by editing the profile', async () => {
  for (const sql of [`role='admin'`, `plan='pro'`, `kyc_verified=true`, `terms_version='2026-12'`, `id='${U.admin}'`]) { if (!(await refused(() => as('c', () => q(`update public.profiles set ${sql} where id='${U.c}'`))))) return false; }
  return true;
});
await attack(28, 'A04', 'Reserved names: register the username "admin" or "dedro" to impersonate staff', async () => {
  for (const n of ['admin', 'dedro', 'support', 'dedro_support']) { try { await as('c', () => q(`update public.profiles set username='${n}' where id='${U.c}'`)); await as('c', () => q(`update public.profiles set username='user_c' where id='${U.c}'`)); return `username "${n}" is allowed`; } catch { /* refused: good */ } }
  return true;
});
await attack(29, 'A04', 'Make yourself the owner of a company that is not yours (forge owner)', async () => { const id = await as('b', () => val(`insert into public.companies (name, owner_id) values ('Fake', '${U.a}') returning id`)).catch(() => null); return id === null || (await val(`select owner_id from public.companies where id='${id}'`)) === U.b; });
await attack(30, 'A04', 'Approve or verify your own company', async () => { const id = await as('b', () => val(`insert into public.companies (name, status, verified) values ('Beta','approved',true) returning id`)); return (await val(`select status||'/'||verified from public.companies where id='${id}'`)) === 'pending/false'; });
await attack(31, 'A04', 'Pay yourself: send demo money to your own account to create money', async () => { const before = Number(await val(`select sum(balance_paise) from public.wallets`)); await as('b', () => q(`select public.wallet_send('user_b', 100)`)).catch(() => {}); return Number(await val(`select sum(balance_paise) from public.wallets`)) === before; });

// ================= A05 INJECTION and weird input =================
await attack(32, 'A05', 'SQL injection through text inputs of money and profile functions', async () => {
  const evil = `x'; drop table public.wallets; --`;
  for (const f of [`wallet_send('${evil.replace(/'/g, "''")}', 100)`, `accept_terms('${evil.replace(/'/g, "''")}')`, `set_plan('${evil.replace(/'/g, "''")}')`, `wallet_open('${evil.replace(/'/g, "''")}')`]) await as('b', () => q(`select public.${f}`)).catch(() => {});
  return (await val(`select count(*) from pg_tables where tablename='wallets'`)) == 1;
});
await attack(33, 'A05', 'Script and HTML in names and posts are stored as harmless text (screen tests check they are shown as text)', async () => {
  const x = `<img src=x onerror=alert(1)><script>alert(1)</script>`;
  await as('b', () => q(`update public.profiles set full_name=$1, bio=$1 where id='${U.b}'`, [x.slice(0, 80)])); return (await val(`select full_name from public.profiles where id='${U.b}'`)) === x.slice(0, 80);
});
await attack(34, 'A05', 'Dangerous links: javascript:, data:, http: and spaces in website fields', async () => {
  for (const w of ['javascript:alert(1)', 'data:text/html,<script>1</script>', 'http://plain.example.com', 'https://a b.com', 'HTTPS://x.com/%0d%0a']) if (!(await refused(() => as('b', () => q(`update public.profiles set website=$1 where id='${U.b}'`, [w]))))) return `accepted: ${w}`;
  return true;
});
await attack(35, 'A05', 'Oversized and nonsense input (10 MB post, 1000 skills, bad usernames)', async () => {
  const bad = [() => as('b', () => q(`insert into public.posts (body) values ($1)`, ['x'.repeat(10_000_000)])), () => as('b', () => q(`update public.profiles set skills=$1 where id='${U.b}'`, [Array.from({ length: 1000 }, (_, i) => 's' + i)])),
    () => as('b', () => q(`update public.profiles set username=$1 where id='${U.b}'`, ['has space'])), () => as('b', () => q(`update public.profiles set username=$1 where id='${U.b}'`, ['ＡＢＣ_unicode'])), () => as('b', () => q(`update public.profiles set username=$1 where id='${U.b}'`, ['a'.repeat(31)]))];
  for (const b of bad) if (!(await refused(b))) return false; return true;
});

// ================= A06 / A10 MONEY ABUSE: bad numbers, limits, order of operations =================
await attack(36, 'A06', 'Money with negative, zero, huge or overflow amounts', async () => {
  const before = Number(await val(`select sum(balance_paise) from public.wallets`));
  for (const f of ['wallet_add(-5)', 'wallet_add(0)', 'wallet_add(9223372036854775807)', `wallet_send('user_a', -100)`, `wallet_send('user_a', 9223372036854775807)`, 'wallet_withdraw(-5)', 'wallet_withdraw(9223372036854775807)']) {
    const r = await as('b', () => val(`select public.${f}`)).catch(() => 'err'); if (r === 'ok') return `${f} was accepted`;
  }
  return Number(await val(`select sum(balance_paise) from public.wallets`)) === before;
});
await attack(37, 'A06', 'Spend more than the balance, or spend from a frozen wallet', async () => {
  const r = await as('c', () => val(`select public.wallet_send('user_a', 500)`)).catch(() => 'err'); // C has a ₹0 wallet
  await as('admin', () => q(`select public.admin_set_frozen('${U.b}', true, 'test')`)); const f = await as('b', () => val(`select public.wallet_send('user_a', 1)`)).catch(() => 'err');
  await as('admin', () => q(`select public.admin_set_frozen('${U.b}', false, 'test')`)); return r !== 'ok' && f !== 'ok';
});
await attack(38, 'A06', 'Pledge or ticket abuse: negative pledge, someone else\'s pledge, closing a campaign you do not own', async () => {
  const camp = await as('a', () => val(`insert into public.campaigns (company_id, title, summary, target_rupees, min_ticket, closes_on) values ('${co}', 'Round', 'A round of funding', 1000000, 1000, '2027-06-01') returning id`)).catch(() => null); await openRound(camp);
  if (!camp) return 'could not create campaign in test';
  const neg = await as('b', () => val(`select public.pledge_campaign('${camp}', -1000)`)).catch(() => 'err');
  const cl = await as('b', () => val(`select public.close_campaign('${camp}')`)).catch(() => 'err');
  const wd = await as('c', () => val(`select public.withdraw_pledge('${camp}')`)).catch(() => 'err');
  return neg !== 'ok' && cl !== 'ok' && wd !== 'ok';
});
await attack(39, 'A06', 'Rate limits: flood posts, comments and messages', async () => {
  let blockedAt = 0; for (let i = 1; i <= 25; i++) { try { await as('c', () => q(`insert into public.posts (body) values ('spam ${i}')`)); } catch { blockedAt = i; break; } }
  return blockedAt > 0 && blockedAt <= 21 ? true : 'never rate limited';
});
await attack(40, 'A06', 'Money is conserved: 400 random operations, then every wallet must equal the sum of its own history', async () => {
  const people = ['a', 'b', 'c']; const names = { a: 'user_a', b: 'user_b', c: 'user_c' }; let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 400; i++) {
    const w = people[Math.floor(rnd() * 3)], o = people[Math.floor(rnd() * 3)], amt = Math.floor(rnd() * 3000) - 200, k = Math.floor(rnd() * 4);
    const sql = [`wallet_add(${amt})`, `wallet_send('${names[o]}', ${amt})`, `wallet_withdraw(${amt})`, `wallet_send('${names[o]}', ${Math.abs(amt)}, 'note')`][k];
    await as(w, () => q(`select public.${sql}`)).catch(() => {});
  }
  const bad = await q(`select w.user_id, w.balance_paise, coalesce(sum(e.amount_paise),0) s from public.wallets w left join public.wallet_entries e on e.user_id=w.user_id group by 1,2 having w.balance_paise <> coalesce(sum(e.amount_paise),0) or w.balance_paise < 0`);
  return bad.length === 0 ? true : 'mismatch: ' + JSON.stringify(bad[0]);
});

// ================= A07 AUTH / account =================
await attack(41, 'A07', 'Delete somebody else\'s account (delete_my_account only touches the caller)', async () => { await as('c', () => q(`select public.delete_my_account()`)).catch(() => {}); return (await val(`select count(*) from auth.users where id in ('${U.a}','${U.b}')`)) == 2; });
await attack(42, 'A07', 'Accept terms as a guest or signed-out visitor to skip the gate', async () => { const g = await as('g', () => val(`select public.accept_terms('2026-12')`)).catch(() => 'err'); const n = await as('anon', () => val(`select public.accept_terms('2026-12')`)).catch(() => 'err'); return g !== 'ok' && n !== 'ok'; });
await attack(43, 'A07', 'Block bypass: a blocked person still messages you', async () => {
  await as('a', () => q(`insert into public.blocks (blocked_id) values ('${U.b}')`));
  const r = await refused(() => as('b', () => q(`insert into public.messages (recipient_id, body) values ('${U.a}', 'hi')`))); return r;
});

// ------------------------------------------------------------------------------------------------------------------------------
const bad = results.filter((r) => !r.defended);
console.log(`\nATTACK SUITE: ${results.length} attacks, ${results.length - bad.length} defended, ${bad.length} NOT defended`);
console.log('id  owasp  result     attack');
for (const r of results) console.log(String(r.id).padEnd(3), r.owasp.padEnd(6), (r.defended ? 'defended' : 'BREACH  ').padEnd(10), r.name + (r.note && !r.defended ? `  [${r.note}]` : ''));
process.exit(bad.length ? 1 : 0);

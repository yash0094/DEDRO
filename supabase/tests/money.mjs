// DEDRO random money test. Thousands of random wallet actions by four people (add, withdraw, send, buy tickets,
// cancel events, pledge to funding rounds, close rounds, pay hired people, admin freeze), and after EVERY action
// we check three rules that must never break:
//   1. Money is conserved: all wallets + money held in open pledges = money added minus money withdrawn.
//   2. Every wallet balance equals the sum of its own ledger lines (nothing moves without a record).
//   3. No balance is ever negative.
// The money is simulated, but the rules are the ones a real wallet needs. A failure prints the seed, so it can be replayed:
//   cd supabase/tests && MONEY_SEED=123 node money.mjs        (defaults: 5 seeds x 400 actions; MONEY_SEEDS, MONEY_OPS)
import { db, U, as, q, val, S, ok, openRound } from './harness.mjs';
await db.exec(`update public.entitlements set free_limit = null, pro_limit = null, business_limit = null`);   // plan limits have their own tests (launch.mjs)

const SEEDS = Number(process.env.MONEY_SEEDS || 5), OPS = Number(process.env.MONEY_OPS || 400);
const FIRST = process.env.MONEY_SEED ? Number(process.env.MONEY_SEED) : 1;
const rng = (seed) => { let t = seed >>> 0; return () => { t += 0x6d2b79f5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };

const PEOPLE = ['a', 'b', 'c', 'admin'];
await db.exec(`update public.profiles set username = 'user_c' where id = '${U.c}'; update public.profiles set username = 'user_admin' where id = '${U.admin}';`);
const uname = { a: 'user_a', b: 'user_b', c: 'user_c', admin: 'user_admin' };
for (const p of PEOPLE) await as(p, () => q(`select public.wallet_open('Person ${p}')`));
const coA = await as('a', () => val(`insert into public.companies (name, status, verified) values ('Alpha Money Ltd', 'approved', true) returning id`));
const coC = await as('c', () => val(`insert into public.companies (name, status, verified) values ('Gamma Money Ltd', 'approved', true) returning id`));
await db.exec(`update public.companies set status = 'approved' where id in ('${coA}', '${coC}')`);
const owners = [{ who: 'a', co: coA }, { who: 'c', co: coC }];
const job = await as('a', () => val(`insert into public.jobs (company_id, title, description, work_mode) values ('${coA}', 'Analyst', 'Analyse things for us', 'hybrid') returning id`));
const app = await as('b', () => val(`insert into public.applications (job_id, note, status) values ('${job}', 'Hire me', 'hired') returning id`));
await db.exec(`update public.applications set status = 'hired' where id = '${app}'`);

const events = [], camps = [];
const isoDay = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10);

async function check(label) {
  const [row] = await q(`select
      (select coalesce(sum(balance_paise), 0) from public.wallets)
        + (select coalesce(sum(paid_paise), 0) from public.campaign_interests where settled = 'held') as inside,
      (select coalesce(sum(amount_paise), 0) from public.wallet_entries where kind in ('add', 'withdraw')) as outside,
      (select count(*) from public.wallets w where w.balance_paise <> (select coalesce(sum(e.amount_paise), 0) from public.wallet_entries e where e.user_id = w.user_id)) as bad_ledgers,
      (select count(*) from public.wallets where balance_paise < 0) as negatives`);
  const good = Number(row.inside) === Number(row.outside) && Number(row.bad_ledgers) === 0 && Number(row.negatives) === 0;
  ok(label, good);
  if (!good) console.log('   ', JSON.stringify(row));
  return good;
}

const tally = {};
const count = (name, result) => { (tally[name] ||= { ok: 0, refused: 0 })[String(result).startsWith('ok') || result === true ? 'ok' : 'refused']++; };

for (let s = 0; s < SEEDS; s++) {
  const seed = FIRST + s, rand = rng(seed);
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];
  const rupees = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
  const before = S.fail;
  for (let i = 0; i < OPS; i++) {
    // Every 100 actions a "new month" begins: old ledger lines are moved back 40 days so monthly and daily limits reset.
    if (i % 100 === 99) await db.exec(`update public.wallet_entries set created_at = created_at - interval '40 days'`);
    const who = pick(PEOPLE), roll = rand();
    let name, result;
    try {
      if (roll < 0.16) { name = 'add'; result = await as(who, () => val(`select public.wallet_add(${rupees(100, 100000)})`)); }
      else if (roll < 0.22) { name = 'withdraw'; result = await as(who, () => val(`select public.wallet_withdraw(${rupees(100, 60000)})`)); }
      else if (roll < 0.38) { name = 'send'; const to = pick(PEOPLE.filter((p) => p !== who)); result = await as(who, () => val(`select public.wallet_send('${uname[to]}', ${rupees(1, 40000)}, 'random')`)); }
      else if (roll < 0.44) { name = 'create_event'; const h = pick(['a', 'c']); const id = await as(h, () => val(`insert into public.events (title, starts_at, price_rupees, capacity) values ('Random event', now() + interval '10 days', ${pick([0, 100, 500, 2500, 20000])}, ${rupees(1, 4)}) returning id`)); events.push({ id, host: h }); result = 'ok'; }
      else if (roll < 0.56 && events.length) { name = 'book'; result = await as(who, () => val(`select public.book_event('${pick(events).id}')`)); }
      else if (roll < 0.60 && events.length) { name = 'cancel_event'; const e = pick(events); const r = await as(e.host, () => q(`delete from public.events where id = '${e.id}' returning id`)); if (r.length) events.splice(events.indexOf(e), 1); result = r.length ? 'ok' : 'none'; }
      else if (roll < 0.64) { name = 'create_round'; const o = pick(owners); const id = await as(o.who, () => val(`insert into public.campaigns (company_id, title, target_rupees, closes_on) values ('${o.co}', 'Random round', ${rupees(5000, 60000)}, '${isoDay(30)}') returning id`)); await openRound(id); camps.push({ id, owner: o.who }); result = 'ok'; }
      else if (roll < 0.76 && camps.length) { name = 'pledge'; result = await as(who, () => val(`select public.pledge_campaign('${pick(camps).id}', ${rupees(500, 30000)}, '')`)); }
      else if (roll < 0.80 && camps.length) { name = 'withdraw_pledge'; result = await as(who, () => val(`select public.withdraw_pledge('${pick(camps).id}')`)); }
      else if (roll < 0.86 && camps.length) { name = 'close_round'; const c = pick(camps); result = await as(c.owner, () => val(`select public.close_campaign('${c.id}')`)); }
      else if (roll < 0.88 && camps.length) { name = 'delete_round'; const c = pick(camps); const r = await as(c.owner, () => q(`delete from public.campaigns where id = '${c.id}' returning id`)); if (r.length) camps.splice(camps.indexOf(c), 1); result = r.length ? 'ok' : 'none'; }
      else if (roll < 0.94) { name = 'pay_applicant'; result = await as('a', () => val(`select public.pay_applicant('${app}', ${rupees(100, 3000)}, 'random')`)); }
      else { name = 'freeze'; result = await as('admin', () => val(`select public.admin_set_frozen('${U[pick(['a', 'b', 'c'])]}', ${rand() < 0.5}, 'random')`)); }
    } catch (e) { result = 'error: ' + String(e.message || e).slice(0, 60); name ||= 'unknown'; }   // a refused action is fine; only broken rules fail the test
    count(name, result);
    if (!(await check(`seed ${seed} action ${i + 1} (${name} -> ${result}): money rules hold`))) { console.log(`Replay with: MONEY_SEED=${seed} MONEY_SEEDS=1 MONEY_OPS=${i + 1} node money.mjs`); break; }
  }
  console.log(`seed ${seed}: ${S.fail === before ? 'all rules held' : 'BROKEN'}`);
}

console.log('\naction        accepted  refused');
for (const [n, t] of Object.entries(tally).sort()) console.log(n.padEnd(15), String(t.ok).padStart(6), String(t.refused).padStart(8));
// The test must really exercise money moving, or it proves nothing.
for (const must of ['add', 'send', 'book', 'pledge', 'close_round', 'pay_applicant']) ok(`the random run really used: ${must}`, (tally[must]?.ok || 0) >= 3);
const [tot] = await q(`select count(*) as entries, (select count(*) from public.wallets) as wallets from public.wallet_entries`);
console.log(`\n${tot.entries} ledger lines across ${tot.wallets} wallets.\n${S.pass} checks passed, ${S.fail} failed.`);
process.exit(S.fail ? 1 : 0);

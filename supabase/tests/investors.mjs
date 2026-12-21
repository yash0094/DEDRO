// DEDRO investor-count tests (migration 0005): the number is private unless the owner switches it on; details never leak.
// Run: cd supabase/tests && node investors.mjs
import { db, U, as, q, val, S, ok, blocked } from './harness.mjs';

const inv = (who, name, cat = 'Private company', co = 'null') => as(who, () => q(`insert into public.investments (name, category, amount, invested_on, company_id) values ('${name}', '${cat}', 1000, '2026-01-01', ${co})`));
await inv('b', 'Alpha Co'); await inv('b', 'Beta Co', 'Equity'); await inv('b', 'alpha co ');          // same company typed twice
await inv('b', 'Some Fund', 'Mutual fund'); await inv('b', 'Gov Bond', 'Bonds');                       // not companies
await inv('c', 'Gamma Co');

ok('default is OFF', (await val(`select show_investor_count from public.profiles where id='${U.b}'`)) === false);
ok('owner always sees own count (companies only, counted once)', (await as('b', () => val(`select public.investor_count('${U.b}')`))) === 2);
ok('owner with nothing invested sees 0', (await as('a', () => val(`select public.investor_count('${U.a}')`))) === 0);
ok('visitor sees nothing while it is OFF', (await as('a', () => val(`select public.investor_count('${U.b}')`))) === null);
ok('guest sees nothing while it is OFF', (await as('g', () => val(`select public.investor_count('${U.b}')`))) === null);
await blocked('signed-out visitor cannot call it', () => as('anon', () => q(`select public.investor_count('${U.b}')`)));

await as('b', () => q(`update public.profiles set show_investor_count = true where id='${U.b}'`));
ok('visitor sees the number once it is ON', (await as('a', () => val(`select public.investor_count('${U.b}')`))) === 2);
ok('guest sees the number once it is ON', (await as('g', () => val(`select public.investor_count('${U.b}')`))) === 2);
ok('another person with the switch OFF stays hidden', (await as('a', () => val(`select public.investor_count('${U.c}')`))) === null);

// Making the count public must not open the investments themselves.
ok('visitor still cannot read any investment row', (await as('a', () => q(`select * from public.investments where user_id='${U.b}'`))).length === 0);
ok('guest still cannot read any investment row', (await as('g', () => q(`select * from public.investments where user_id='${U.b}'`))).length === 0);
ok('visitor sees no valuations', (await as('a', () => q(`select * from public.valuations`))).length === 0);
await blocked('visitor cannot insert an investment for someone else', () => as('a', () => q(`insert into public.investments (user_id, name, amount, invested_on) values ('${U.b}', 'Fake', 1, '2026-01-01')`)));

// Only the owner can change the switch.
await blocked('nobody else can switch it on for someone', () => as('a', async () => { const r = await q(`update public.profiles set show_investor_count = true where id='${U.c}' returning id`); if (!r.length) throw new Error('0 rows'); }));
ok('their switch is still OFF', (await val(`select show_investor_count from public.profiles where id='${U.c}'`)) === false);

// Switching OFF hides it again straight away.
await as('b', () => q(`update public.profiles set show_investor_count = false where id='${U.b}'`));
ok('hidden again right after switching OFF', (await as('a', () => val(`select public.investor_count('${U.b}')`))) === null);
ok('owner still sees it', (await as('b', () => val(`select public.investor_count('${U.b}')`))) === 2);

// The function must never return anything but a number or null.
ok('function returns only an integer', (await val(`select pg_typeof(public.investor_count('${U.b}'))::text`)) === 'integer');
// Download my data includes the owner's switch.
ok('my data export has the switch', JSON.stringify(await as('b', () => val(`select public.export_my_data()`))).includes('show_investor_count'));

console.log(`investors: ${S.pass} passed, ${S.fail} failed`); process.exit(S.fail ? 1 : 0);

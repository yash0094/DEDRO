// Shared test setup: a throw-away Postgres (PGlite) with the real schema.sql and three helpers.
// as(who, fn) runs fn as that person; blocked() expects a refusal; ok() records a check.
// DEDRO database tests. Runs the real schema.sql in PGlite (Postgres compiled to WebAssembly)
// with a small stand-in for Supabase's auth and storage, then tries to break every rule.
// Run: cd supabase/tests && npm i @electric-sql/pglite && node run.mjs
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';

export const db = new PGlite();
import { SUPABASE_STUB } from './stub.mjs';
export { SUPABASE_STUB };
await db.exec(SUPABASE_STUB);
await db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'));

export const U = { a: '00000000-0000-0000-0000-00000000000a', b: '00000000-0000-0000-0000-00000000000b', c: '00000000-0000-0000-0000-00000000000c', g: '00000000-0000-0000-0000-0000000000ee', admin: '00000000-0000-0000-0000-0000000000ad' };
for (const [k, id] of Object.entries(U)) await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, `${k}@x.test`, { full_name: `User ${k.toUpperCase()}` }]);
await db.exec(`update public.profiles set username = 'user_a' where id = '${U.a}'; update public.profiles set username = 'user_b' where id = '${U.b}';
               update public.profiles set role = 'admin' where id = '${U.admin}';`);

export const S = { pass: 0, fail: 0 };
// Everybody signs in with the second step done (aal2), as admins must since update 0016; asLevel(who, 'aal1', fn) tries the password-only sign-in.
export const as = async (who, fn) => asLevel(who, 'aal2', fn);
export const asLevel = async (who, aal, fn) => {
  const claims = who === 'anon' ? { role: 'anon' } : { sub: U[who] ?? who, role: 'authenticated', is_anonymous: who === 'g', aal };
  await db.exec(`reset role; select set_config('request.jwt.claims', '${JSON.stringify(claims)}', false); set role ${who === 'anon' ? 'anon' : 'authenticated'};`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claims', '', false);`); }
};
export const q = async (sql, params) => {
  // A file delete in these tests stands for a call to Supabase's Storage API, which switches this setting on for its own work.
  const file = /^\s*delete from storage\.objects/i.test(sql);
  if (file) await db.exec(`select set_config('storage.allow_delete_query', 'true', false)`);
  try { return (await db.query(sql, params)).rows; } finally { if (file) await db.exec(`select set_config('storage.allow_delete_query', 'false', false)`); }
};
/** True when a change was refused: either an error, or no row was touched. */
export const refused = async (fn) => { try { return (await fn()).length === 0; } catch { return true; } };
export const ok = (name, cond) => { if (cond) { S.pass++; } else { S.fail++; console.log('FAIL', name); } };
export const blocked = async (name, fn) => { try { await fn(); S.fail++; console.log('FAIL (allowed)', name); } catch { S.pass++; } };
export const val = async (sql) => Object.values((await db.query(sql)).rows[0])[0];

// Optional: DEMO_SEED=0.05 node attacks.mjs  -> the same tests, but on a database already full of the demo seed.
if (process.env.DEMO_SEED) {
  const { loadInto } = await import('../../scripts/demo/load.mjs');
  await loadInto(async (sql, p) => (await db.query(sql, p)).rows, { scale: Number(process.env.DEMO_SEED), log: () => {} });
}

/** Stands for "an admin read this round and approved it" (the review itself is tested in launch.mjs). */
export const openRound = async (id) => { await db.query(`update public.campaigns set review_status = 'approved' where id = $1`, [id]); return id; };

// Staging e-mail sandbox: does what the real sender does (supabase/functions/send-email), but writes each e-mail as a file instead of sending it.
//   node --experimental-strip-types scripts/email/sandbox.mjs            (after scripts/staging/up.sh)
//   FAIL=2 ...  makes the first 2 "fail", to see the retry rules work.  Files: /tmp/dedro-mail/
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from '../../supabase/functions/_shared/email.ts';
const pg = createRequire(join(dirname(fileURLToPath(import.meta.url)), '../demo/package.json'))('pg');
const db = new pg.Client({ connectionString: `postgres://postgres@127.0.0.1:${process.env.STAGING_PG_PORT ?? 55432}/dedro` }); await db.connect();
const OUT = process.env.MAIL_DIR ?? '/tmp/dedro-mail'; mkdirSync(OUT, { recursive: true });
const asServer = async (sql, params) => { await db.query(`begin; select set_config('request.jwt.claims', '{"role":"service_role"}', true); set local role service_role;`); try { const r = await db.query(sql, params); await db.query('commit'); return r.rows; } catch (e) { await db.query('rollback'); throw e; } };
let fail = Number(process.env.FAIL ?? 0), sent = 0, failed = 0;
const reminders = (await asServer('select public.queue_due_emails() n'))[0].n;
const due = await asServer('select * from public.email_take(100)');
for (const m of due) {
  const mail = render({ template: m.template, subject: m.subject, data: m.data, full_name: m.full_name }, 'http://127.0.0.1:8100');
  if (fail > 0) { fail--; failed++; await asServer('select public.email_done($1, false, $2, $3)', [m.id, '', 'sandbox: pretend failure']); continue; }
  writeFileSync(join(OUT, `${m.id}.html`), mail.html); writeFileSync(join(OUT, `${m.id}.txt`), `To: ${m.email}\nSubject: ${mail.subject}\n\n${mail.text}\n`);
  await asServer('select public.email_done($1, true, $2, $3)', [m.id, 'sandbox', '']); sent++;
}
console.log(`sandbox: ${reminders} reminders queued, ${due.length} taken, ${sent} written to ${OUT}, ${failed} failed on purpose`);
await db.end();

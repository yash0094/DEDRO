// DEDRO resume tests (migration 0002). A resume is private to the applicant and the hiring company, only while the application is open;
// closing it queues the real file for deletion and ends the company's access. Run: cd supabase/tests && node resume.mjs
import { db, U, as, q, val, S, ok, blocked } from './harness.mjs';

const coA = await as('a', () => val(`insert into public.companies (name, status, verified) values ('Resume Co', 'approved', true) returning id`));
await db.exec(`update public.companies set status = 'approved' where id = '${coA}'`);
const mkJob = async (title) => as('a', () => val(`insert into public.jobs (company_id, title, description, work_mode) values ('${coA}', '${title}', 'Some work to do here', 'hybrid') returning id`));
const file = async (who, name, bucket = 'private-docs') => { const p = `${U[who]}/${name}`; await db.query(`insert into storage.objects (bucket_id, name) values ($1, $2)`, [bucket, p]); return p; };
const apply = (who, job, path) => as(who, () => val(`insert into public.applications (job_id, note, resume_path) values ('${job}', 'Hi', ${path ? `'${path}'` : 'null'}) returning id`));
const canRead = async (who, path) => (await as(who, () => q(`select name from storage.objects where bucket_id='private-docs' and name='${path}'`))).length === 1;
const queue = async () => q(`select path, owner_id from public.file_cleanup order by id`);

const job1 = await mkJob('Analyst');
// ---- applying ----
ok('apply without a resume still works', !!(await apply('c', job1, null)));
await blocked('resume from someone else\'s folder', async () => apply('b', job1, await file('c', 'resume-stolen.pdf')));
await blocked('file name not marked as a resume', async () => apply('b', job1, await file('b', 'passport.pdf')));
await blocked('resume file that was never uploaded', () => apply('b', job1, `${U.b}/resume-ghost.pdf`));
await blocked('path trick with ..', () => apply('b', job1, `${U.b}/../${U.c}/resume-x.pdf`));
const r1 = await file('b', 'resume-1.pdf');
const app1 = await apply('b', job1, r1);
ok('apply with own resume', !!app1 && (await val(`select resume_path from public.applications where id='${app1}'`)) === r1);
const job2 = await mkJob('Designer');
await blocked('same file used for a second application', () => apply('b', job2, r1));
await blocked('guest cannot apply with a resume', async () => apply('g', job2, await file('g', 'resume-g.pdf')));

// ---- who can open it while the application is open ----
ok('applicant can open own resume', await canRead('b', r1));
ok('hiring company can open it', await canRead('a', r1));
ok('a stranger cannot', !(await canRead('c', r1)) && !(await canRead('admin', r1)) );
ok('signed-out visitor cannot', (await as('anon', () => q(`select name from storage.objects where name='${r1}'`)).catch(() => [])).length === 0);
const otherCo = await as('c', () => val(`insert into public.companies (name) values ('Other Co') returning id`));
await db.exec(`update public.companies set status = 'approved' where id = '${otherCo}'`);
ok('another company cannot open it', !(await canRead('c', r1)));
ok('company cannot delete the file', (await as('a', () => q(`delete from storage.objects where bucket_id='private-docs' and name='${r1}' returning name`))).length === 0);
await blocked('company cannot swap the resume link', () => as('a', () => q(`update public.applications set resume_path = '${U.b}/resume-other.pdf' where id='${app1}'`)));
ok('applicant cannot change the application either (only the company moves stages)', (await as('b', () => q(`update public.applications set resume_path = null where id='${app1}' returning id`))).length === 0 && (await val(`select resume_path from public.applications where id='${app1}'`)) === r1);
await as('a', () => q(`update public.applications set status = 'screening' where id='${app1}'`));
ok('moving to a middle stage keeps the resume', (await val(`select resume_path from public.applications where id='${app1}'`)) === r1 && (await queue()).length === 0 && await canRead('a', r1));

// ---- file_cleanup list is locked down ----
await blocked('nobody adds to the list directly', () => as('b', () => q(`insert into public.file_cleanup (bucket, path, owner_id) values ('private-docs', '${r1}', '${U.b}')`)));
await blocked('signed-out visitor reads the list', () => as('anon', () => q(`select * from public.file_cleanup`)));

// ---- closing: hired ----
await as('a', () => q(`update public.applications set status = 'hired' where id='${app1}'`));
ok('hired: link cleared and file queued for the applicant', (await val(`select resume_path from public.applications where id='${app1}'`)) === null && JSON.stringify(await queue()) === JSON.stringify([{ path: r1, owner_id: U.b }]));
ok('hired: company can no longer open it', !(await canRead('a', r1)));
ok('hired: applicant can still open their own file until it is deleted', await canRead('b', r1));
ok('only the applicant (and an admin) sees the list', (await as('b', () => q(`select * from public.file_cleanup`))).length === 1 && (await as('admin', () => q(`select * from public.file_cleanup`))).length === 1 && (await as('a', () => q(`select * from public.file_cleanup`))).length === 0 && (await as('c', () => q(`select * from public.file_cleanup`))).length === 0);
await blocked('a stranger cannot clear the list', async () => { const r = await as('c', () => q(`delete from public.file_cleanup returning id`)); if (!r.length) throw new Error('blocked'); });
ok('the company cannot delete the file or clear the list', (await as('a', () => q(`delete from storage.objects where bucket_id='private-docs' and name='${r1}' returning name`))).length === 0 && (await as('a', () => q(`delete from public.file_cleanup returning id`))).length === 0);
ok('the applicant deletes the real file, then clears the list', (await as('b', () => q(`delete from storage.objects where bucket_id='private-docs' and name='${r1}' returning name`))).length === 1 && (await as('b', () => q(`delete from public.file_cleanup returning id`))).length === 1 && (await queue()).length === 0);

// ---- closing: rejected ----
const r2 = await file('b', 'resume-2.pdf'); const app2 = await apply('b', job2, r2);
await as('a', () => q(`update public.applications set status = 'rejected' where id='${app2}'`));
ok('rejected: queued and link cleared', (await queue()).length === 1 && (await val(`select resume_path from public.applications where id='${app2}'`)) === null);
await db.exec(`delete from public.file_cleanup`);

// ---- closing: withdrawn ----
const job3 = await mkJob('Writer');
const r3 = await file('b', 'resume-3.pdf'); const app3 = await apply('b', job3, r3);
await as('b', () => q(`delete from public.applications where id='${app3}'`));
ok('withdrawn: file queued for the applicant', JSON.stringify(await queue()) === JSON.stringify([{ path: r3, owner_id: U.b }]));
await db.exec(`delete from public.file_cleanup`);

// ---- closing: job removed (cascade) ----
const job4 = await mkJob('Temp');
const r4 = await file('b', 'resume-4.pdf'); await apply('b', job4, r4);
await as('a', () => q(`delete from public.jobs where id='${job4}'`));
ok('job removed: applicant file queued', JSON.stringify(await queue()) === JSON.stringify([{ path: r4, owner_id: U.b }]));
await db.exec(`delete from public.file_cleanup`);

// ---- closing: company removed, account deleted ----
const coD = await as('c', () => val(`insert into public.companies (name, status) values ('Doomed Co', 'approved') returning id`));
await db.exec(`update public.companies set status = 'approved' where id = '${coD}'`);
const job5 = await as('c', () => val(`insert into public.jobs (company_id, title, description, work_mode) values ('${coD}', 'Role', 'Some work to do here', 'remote') returning id`));
const r5 = await file('b', 'resume-5.pdf'); await apply('b', job5, r5);
await as('c', () => q(`delete from public.companies where id='${coD}'`));
ok('company removed: file queued', (await queue()).length === 1 && (await queue())[0].path === r5);
await db.exec(`delete from public.file_cleanup`);

// ---- the two guest/other rules still hold ----
ok('every table still has the guest rule', (await val(`select count(*) from pg_tables t where schemaname='public' and tablename not in ('profiles','notifications','support_tickets','schema_migrations') and (select count(*) from pg_policies p where p.schemaname='public' and p.tablename=t.tablename and p.policyname like 'guests are read-only%') < 3`)) == 0);
ok('old applications keep working (no resume)', (await val(`select count(*) from public.applications where resume_path is null`)) >= 1);

console.log(`${S.pass} checks passed, ${S.fail} failed.`);
process.exit(S.fail ? 1 : 0);

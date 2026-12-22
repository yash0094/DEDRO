// A small stand-in for the Supabase front door, for the PRIVATE STAGING copy only (never used by the live site).
// Real parts: Postgres with DEDRO's own migrations and rules, and PostgREST (the same API server Supabase uses).
// Pretend parts: sign-in (email + password, guest), file storage and the AI functions. Google sign-in, captcha and e-mail cannot be tested here.
import { check as totpOk, newSecret } from './totp.mjs';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, request } from 'node:http';
import { createRequire } from 'node:module';
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pg = createRequire(join(here, '../demo/package.json'))('pg');
const { PORT = '8100', REST_PORT = '3100', DB = '', JWT_SECRET = '', SITE = '', FILES = '/tmp/dedro-staging/files', AI = 'off' } = process.env;
if (!DB || !JWT_SECRET) { console.error('Start this with scripts/staging/up.sh'); process.exit(2); }
if (!/127\.0\.0\.1|localhost/.test(DB)) { console.error('Staging only talks to a database on this computer. Refusing.'); process.exit(2); }
const pool = new pg.Pool({ connectionString: DB, max: 20 });
const b64 = (x) => Buffer.from(x).toString('base64url');
const sign = (claims) => { const h = b64('{"alg":"HS256","typ":"JWT"}'), p = b64(JSON.stringify(claims)); return `${h}.${p}.${createHmac('sha256', JWT_SECRET).update(`${h}.${p}`).digest('base64url')}`; };
const read = (t) => { try { const [h, p, s] = String(t).split('.'); const w = createHmac('sha256', JWT_SECRET).update(`${h}.${p}`).digest(); const g = Buffer.from(s, 'base64url'); if (w.length !== g.length || !timingSafeEqual(w, g)) return null; const c = JSON.parse(Buffer.from(p, 'base64url')); return c.exp > Date.now() / 1000 ? c : null; } catch { return null; } };
await pool.query('create schema if not exists staging; create table if not exists staging.logins (user_id uuid primary key references auth.users(id) on delete cascade, password text); create table if not exists staging.refresh (token text primary key, user_id uuid references auth.users(id) on delete cascade); alter table staging.refresh add column if not exists aal text not null default \'aal1\'; create table if not exists staging.challenges (id uuid primary key default gen_random_uuid(), factor_id uuid references auth.mfa_factors(id) on delete cascade, at timestamptz default now())');

const json = (r, code, body, extra = {}) => { r.writeHead(code, { 'content-type': 'application/json', ...extra }); r.end(body === undefined ? '' : JSON.stringify(body)); };
const body = (q) => new Promise((ok) => { const a = []; q.on('data', (d) => a.push(d)); q.on('end', () => ok(Buffer.concat(a))); });
// Like Supabase: the user carries their authenticator apps, and the sign-in token says how strong the sign-in was (aal1 password, aal2 second step).
const factorsOf = async (id) => (await pool.query("select id, friendly_name, factor_type::text, status::text, created_at, updated_at from auth.mfa_factors where user_id = $1 order by created_at", [id])).rows;
const userJson = async (u) => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email ?? '', is_anonymous: u.is_anonymous, app_metadata: { provider: u.is_anonymous ? 'anonymous' : 'email' }, user_metadata: u.raw_user_meta_data ?? {}, created_at: u.created_at, factors: await factorsOf(u.id) });
async function session(u, aal = 'aal1') {
  const now = Math.floor(Date.now() / 1000), refresh = randomBytes(12).toString('hex');
  await pool.query('insert into staging.refresh (token, user_id, aal) values ($1, $2, $3)', [refresh, u.id, aal]); await pool.query('update auth.users set last_sign_in_at = now() where id = $1', [u.id]);
  return { access_token: sign({ sub: u.id, role: 'authenticated', aud: 'authenticated', is_anonymous: u.is_anonymous, email: u.email ?? '', aal, session_id: refresh, amr: [{ method: 'password', timestamp: now }, ...(aal === 'aal2' ? [{ method: 'totp', timestamp: now }] : [])], iat: now, exp: now + 3600 }), token_type: 'bearer', expires_in: 3600, expires_at: now + 3600, refresh_token: refresh, user: await userJson(u) };
}
/** Runs one statement as the signed-in person, so the real storage rules decide. */
async function asPerson(claims, sql, params) {
  const cx = await pool.connect();
  try { await cx.query('begin'); await cx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims ?? { role: 'anon' })]); await cx.query(`set local role ${claims ? 'authenticated' : 'anon'}`); await cx.query(`set local storage.allow_delete_query = 'true'`); const r = await cx.query(sql, params); await cx.query('commit'); return r; }
  catch (e) { await cx.query('rollback').catch(() => {}); throw e; } finally { cx.release(); }
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webmanifest': 'application/manifest+json' };
// Same security headers as the live site is meant to have (read from render.yaml).
const yaml = readFileSync(join(here, '../../render.yaml'), 'utf8'); const HEAD = {};
for (const m of yaml.matchAll(/name: ([\w-]+)\n\s+value: (.+)/g)) if (!/^EXPO|NODE|Strict/.test(m[1])) HEAD[m[1]] = m[2].replace(/^"|"$/g, '');

createServer(async (q, r) => {
  const u = new URL(q.url, 'http://x'); const p = u.pathname; const claims = read((q.headers.authorization ?? '').replace(/^Bearer /, ''));
  try {
    if (p.startsWith('/rest/v1')) {
      const h = { ...q.headers, host: 'localhost' }; if (!claims) delete h.authorization; delete h.apikey;
      const up = request({ host: '127.0.0.1', port: REST_PORT, method: q.method, path: q.url.replace('/rest/v1', '') || '/', headers: h }, (x) => { r.writeHead(x.statusCode, x.headers); x.pipe(r); });
      up.on('error', () => json(r, 503, { message: 'upstream' })); q.pipe(up); return;
    }
    if (p.startsWith('/auth/v1/')) {
      const a = p.slice(9); const b = q.method === 'POST' || q.method === 'PUT' ? JSON.parse((await body(q)).toString() || '{}') : {};
      if (a === 'signup') {
        if (b.email) {
          if ((await pool.query('select 1 from auth.users where email = $1', [b.email])).rowCount) return json(r, 422, { code: 'user_already_exists', msg: 'User already registered' });
          if ((b.password ?? '').length < 8) return json(r, 422, { code: 'weak_password', msg: 'Password should be at least 8 characters' });
        }
        const u2 = (await pool.query('insert into auth.users (id, email, raw_user_meta_data, is_anonymous) values (gen_random_uuid(), $1, $2, $3) returning *', [b.email ?? null, b.data ?? {}, !b.email])).rows[0];
        if (b.email) await pool.query('insert into staging.logins values ($1, $2)', [u2.id, b.password]);
        return json(r, 200, await session(u2));
      }
      if (a === 'token' && u.searchParams.get('grant_type') === 'password') {
        const x = (await pool.query('select a.* from auth.users a left join staging.logins l on l.user_id = a.id where a.email = $1 and (l.password = $2 or a.encrypted_password = extensions.crypt($2, a.encrypted_password))', [b.email, b.password])).rows[0];
        return x ? json(r, 200, await session(x)) : json(r, 400, { code: 'invalid_credentials', msg: 'Invalid login credentials' });
      }
      if (a === 'token') { const x = (await pool.query('delete from staging.refresh where token = $1 returning user_id, aal', [b.refresh_token])).rows[0]; const y = x && (await pool.query('select * from auth.users where id = $1', [x.user_id])).rows[0]; return y ? json(r, 200, await session(y, x.aal)) : json(r, 400, { code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }); }
      if (a === 'recover') { const x = (await pool.query('select * from auth.users where email = $1', [b.email])).rows[0]; if (x) await pool.query('create table if not exists staging.mail (email text, token text, at timestamptz default now())').then(async () => pool.query('insert into staging.mail values ($1, $2)', [b.email, (await session(x)).access_token])); return json(r, 200, {}); }   // the "e-mail" is a row the tests can read
      if (a === 'user' && q.method === 'PUT') { const y = claims && (await pool.query('select * from auth.users where id = $1', [claims.sub])).rows[0]; if (!y) return json(r, 401, { msg: 'invalid JWT' }); if (b.password) { if (b.password.length < 8) return json(r, 422, { code: 'weak_password', msg: 'Password should be at least 8 characters' }); await pool.query('insert into staging.logins values ($1, $2) on conflict (user_id) do update set password = excluded.password', [y.id, b.password]); } return json(r, 200, await userJson(y)); }
      if (a === 'user') { const y = claims && (await pool.query('select * from auth.users where id = $1', [claims.sub])).rows[0]; return y ? json(r, 200, await userJson(y)) : json(r, 401, { msg: 'invalid JWT' }); }
      // Second sign-in step (TOTP), the same requests and answers as Supabase Auth.
      if (a.startsWith('factors')) {
        if (!claims) return json(r, 401, { msg: 'invalid JWT' });
        const [, fid, act] = a.split('/'); const mine = fid && (await pool.query('select * from auth.mfa_factors where id = $1 and user_id = $2', [fid, claims.sub]).catch(() => ({ rows: [] }))).rows[0];
        if (!fid && q.method === 'POST') {
          const verified = (await factorsOf(claims.sub)).filter((f) => f.status === 'verified').length;
          if (verified && claims.aal !== 'aal2') return json(r, 422, { code: 'insufficient_aal', msg: 'AAL2 required to enroll a new factor' });
          await pool.query("delete from auth.mfa_factors where user_id = $1 and status = 'unverified'", [claims.sub]);
          const secret = newSecret(), f = (await pool.query("insert into auth.mfa_factors (user_id, friendly_name, factor_type, status, secret) values ($1, $2, 'totp', 'unverified', $3) returning id", [claims.sub, b.friendly_name ?? null, secret])).rows[0];
          const uri = `otpauth://totp/DEDRO:${encodeURIComponent(claims.email || 'admin')}?secret=${secret}&issuer=${encodeURIComponent(b.issuer ?? 'DEDRO')}`;
          return json(r, 200, { id: f.id, type: 'totp', friendly_name: b.friendly_name ?? '', totp: { qr_code: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="160" height="160" fill="#fff"/><text x="80" y="84" font-size="12" text-anchor="middle">QR (staging)</text></svg>`, secret, uri } });
        }
        if (!mine) return json(r, 404, { code: 'mfa_factor_not_found', msg: 'Factor not found' });
        if (act === 'challenge') { const ch = (await pool.query('insert into staging.challenges (factor_id) values ($1) returning id, at', [fid])).rows[0]; return json(r, 200, { id: ch.id, type: 'totp', expires_at: Math.floor(new Date(ch.at).getTime() / 1000) + 300 }); }
        if (act === 'verify') {
          const ch = (await pool.query("delete from staging.challenges where id = $1 and factor_id = $2 and at > now() - interval '5 minutes' returning id", [b.challenge_id, fid])).rows[0];
          if (!ch) return json(r, 422, { code: 'mfa_challenge_expired', msg: 'Challenge has expired, verify against another challenge or create a new factor.' });
          if (!totpOk(mine.secret, b.code)) return json(r, 422, { code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' });
          await pool.query("update auth.mfa_factors set status = 'verified', updated_at = now() where id = $1", [fid]);
          return json(r, 200, await session((await pool.query('select * from auth.users where id = $1', [claims.sub])).rows[0], 'aal2'));
        }
        if (q.method === 'DELETE') {
          if (mine.status === 'verified' && claims.aal !== 'aal2') return json(r, 422, { code: 'insufficient_aal', msg: 'AAL2 required to unenroll a verified factor' });
          await pool.query('delete from auth.mfa_factors where id = $1', [fid]); return json(r, 200, { id: fid });
        }
        return json(r, 404, { msg: 'not part of staging' });
      }
      if (a === 'health') return json(r, 200, { name: 'GoTrue', description: 'staging' });
      if (a === 'logout') {   // like Supabase: 'global' ends every session, 'local' this one, 'others' all but this one
        const scope = u.searchParams.get('scope') ?? 'global';
        if (claims) await pool.query(`delete from staging.refresh where user_id = $1 and ($2 = 'global' or ($2 = 'local' and token = $3) or ($2 = 'others' and token <> $3))`, [claims.sub, scope, claims.session_id ?? '']);
        return json(r, 204);
      }
      return json(r, 404, { msg: 'not part of staging' });
    }
    if (p.startsWith('/storage/v1/object')) {
      const parts = decodeURIComponent(p.slice('/storage/v1/object'.length)).split('/').filter(Boolean);
      const file = (b, n) => { const f = normalize(join(FILES, b, n)); if (!f.startsWith(normalize(FILES))) throw new Error('bad path'); return f; };
      const send = (b, n) => { const f = file(b, n); if (!existsSync(f)) return json(r, 404, { message: 'Object not found' }); r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream', 'content-length': statSync(f).size }); createReadStream(f).pipe(r); };
      if (parts[0] === 'public') { const bk = (await pool.query('select public from storage.buckets where id = $1', [parts[1]])).rows[0]; return bk?.public ? send(parts[1], parts.slice(2).join('/')) : json(r, 400, { message: 'Bucket not found' }); }
      if (parts[0] === 'signed') { const c = read(u.searchParams.get('token')); return c ? send(c.b, c.n) : json(r, 400, { message: 'InvalidJWT' }); }
      if (parts[0] === 'sign') { const [, b, ...n] = parts; const name = n.join('/'); await body(q); const ok = (await asPerson(claims, 'select 1 from storage.objects where bucket_id = $1 and name = $2', [b, name])).rowCount; return ok ? json(r, 200, { signedURL: `/object/signed/x?token=${sign({ b, n: name, exp: Math.floor(Date.now() / 1000) + 60 })}` }) : json(r, 400, { message: 'Object not found' }); }
      if (parts[0] === 'list') { const b = JSON.parse((await body(q)).toString() || '{}'); const x = await asPerson(claims, 'select name, id from storage.objects where bucket_id = $1 and name like $2 limit $3', [parts[1], `${b.prefix ?? ''}%`, b.limit ?? 100]); return json(r, 200, x.rows.map((o) => ({ id: o.id, name: o.name.slice((b.prefix ?? '').length).replace(/^\//, '') }))); }
      if (q.method === 'DELETE') { const b = JSON.parse((await body(q)).toString() || '{}'); const x = await asPerson(claims, 'delete from storage.objects where bucket_id = $1 and name = any($2) returning name', [parts[0], b.prefixes ?? []]); for (const o of x.rows) rmSync(file(parts[0], o.name), { force: true }); return json(r, 200, x.rows); }
      const [b, ...n] = parts; const name = n.join('/'); const raw = await body(q); let data = raw, type = q.headers['content-type'] ?? '';
      if (/multipart/.test(type)) { const s = raw.indexOf('\r\n\r\n', raw.lastIndexOf('filename=')); const e = raw.lastIndexOf('\r\n--'); const head = raw.subarray(Math.max(0, s - 300), s).toString(); type = head.match(/Content-Type: ([^\r\n]+)/i)?.[1] ?? 'application/octet-stream'; data = raw.subarray(s + 4, e); }
      const bk = (await pool.query('select * from storage.buckets where id = $1', [b])).rows[0]; if (!bk) return json(r, 404, { message: 'Bucket not found' });
      if (data.length > Number(bk.file_size_limit)) return json(r, 413, { message: 'The object exceeded the maximum allowed size' });
      if (bk.allowed_mime_types && !bk.allowed_mime_types.includes(type.split(';')[0])) return json(r, 415, { message: `mime type ${type} is not supported` });
      try { await asPerson(claims, 'insert into storage.objects (bucket_id, name, metadata) values ($1, $2, $3)', [b, name, { size: data.length, mimetype: type }]); } catch (e) { return json(r, 403, { message: 'new row violates row-level security policy' }); }
      const f = file(b, name); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, data); return json(r, 200, { Key: `${b}/${name}`, path: name });
    }
    if (p.startsWith('/functions/v1/')) { await body(q); return AI === 'off' ? json(r, 503, { error: 'The assistant is resting. Please try again later.' }) : json(r, 200, { reply: 'Staging reply: the real AI is not connected here.' }); }
    if (p.startsWith('/realtime/')) return json(r, 404, {});
    // the website itself
    const f = normalize(join(SITE, p)); const hit = f.startsWith(normalize(SITE)) && existsSync(f) && statSync(f).isFile() ? f : join(SITE, 'index.html');
    r.writeHead(200, { 'content-type': TYPES[extname(hit)] ?? 'application/octet-stream', ...HEAD }); createReadStream(hit).pipe(r);
  } catch (e) { json(r, 500, { message: String(e.message ?? e) }); }
}).on('upgrade', (_q, s) => s.destroy()).listen(Number(PORT), '127.0.0.1', () => console.log(`staging on http://127.0.0.1:${PORT}`));

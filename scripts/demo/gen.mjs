// Builds ALL fake demo rows in memory (no database, no network). Same seed = same data, so runs are reproducible.
// Every row gets is_demo = true. Real listed companies are included only with public facts (see listed.mjs).
import { REGIONS, CITIES, HUBS, SECTORS, STAGES, JOB_TITLES, PAY, EVENT_KINDS, VENUES, COMMUNITY_NAMES, companyNameParts } from './pools.mjs';
import * as T from './texts.mjs';
import { LISTED } from './listed.mjs';

export const DAY = 86400000;
export const AVATARS = 120;
const slug = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function generate({ scale = 1, seed = 20261222, now = Date.UTC(2026, 11, 22), contentImages = [] } = {}) {
  // ---- tiny seeded random generator
  let a = seed >>> 0;
  const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const chance = (p) => rnd() < p;
  const wpick = (pairs) => { let t = pairs.reduce((s, p) => s + p[1], 0), r = rnd() * t; for (const [v, w] of pairs) { if ((r -= w) < 0) return v; } return pairs[0][0]; };
  const hex = (n) => Array.from({ length: n }, () => Math.floor(rnd() * 16).toString(16)).join('');
  const uuid = () => `${hex(8)}-${hex(4)}-4${hex(3)}-${'89ab'[int(0, 3)]}${hex(3)}-${hex(12)}`;
  const sub = (s, m) => s.replace(/\{(\w+)\}/g, (_, k) => (m[k] ?? `{${k}}`));
  const iso = (ms) => new Date(ms).toISOString();
  const startMs = now - 5 * 365 * DAY;
  const between = (lo, hi, bias = 1) => lo + (hi - lo) * Math.pow(rnd(), bias); // bias < 1 leans late
  const N = (x) => Math.max(1, Math.round(x * scale));

  const T_ = {}; const add = (t, row) => (T_[t] ??= []).push(row);
  const anchorOf = (city) => (CITIES[city] ?? CITIES.Mumbai)[1];
  const place = (city) => { const [la, ln] = pick(anchorOf(city)); return [Math.round((la + (rnd() - 0.5) * 0.018) * 1e6) / 1e6, Math.round((ln + (rnd() - 0.5) * 0.018) * 1e6) / 1e6]; };
  const regionOf = (city) => REGIONS[(CITIES[city] ?? ['hindi'])[0]];

  // ---- people
  const nUsers = N(10000);
  const users = [];
  const usedNames = new Set();
  const marketOwner = { id: uuid(), email: 'market-data@demo.dedro.invalid', name: 'Market Data (demo)', username: 'demo_market_data', city: 'Mumbai', type: 'user', created: startMs };
  users.push(marketOwner);
  for (let i = 1; i <= nUsers; i++) {
    const city = wpick(HUBS), r = regionOf(city), female = chance(0.42);
    const first = pick(female ? r.f : r.m), last = pick(r.s);
    const full = `${first} ${last}`;
    let uname = (first + (chance(0.5) ? '.' : '_') + last).toLowerCase(); if (usedNames.has(uname) || chance(0.4)) uname += int(1, 9999); while (usedNames.has(uname)) uname += int(0, 9);
    usedNames.add(uname);
    const type = wpick([['user', 60], ['investor', 20], ['founder', 20]]);
    users.push({ id: uuid(), email: `u${String(i).padStart(5, '0')}@demo.dedro.invalid`, name: full, username: uname, city, type, created: between(startMs, now - 2 * DAY, 0.6) });
  }
  const people = users.slice(1);
  const founders = people.filter((u) => u.type === 'founder'), investors = people.filter((u) => u.type === 'investor');
  const sectorNames = Object.keys(SECTORS);

  // ---- private (fake) companies, owned by founders
  const nPrivate = N(300);
  const companies = [], takenNames = new Set(LISTED.map((x) => x.name.toLowerCase()));
  for (let i = 0; i < nPrivate; i++) {
    const owner = founders[i % founders.length];
    const city = chance(0.75) ? owner.city : wpick(HUBS), sector = pick(sectorNames), S = SECTORS[sector];
    let name; do { name = chance(0.5) ? `${pick(companyNameParts.PREFIX)} ${pick(S.words)}` : `${pick(companyNameParts.PREFIX)} ${pick(companyNameParts.SUFFIX)}`; } while (takenNames.has(name.toLowerCase()));
    takenNames.add(name.toLowerCase());
    const stage = wpick(STAGES), team = stage === 'idea' ? int(1, 3) : stage === 'pre-seed' ? int(2, 8) : stage === 'seed' ? int(5, 25) : stage === 'series-a' ? int(20, 90) : stage === 'growth' ? int(60, 400) : int(8, 250);
    const created = Math.max(owner.created + DAY, between(startMs, now - 10 * DAY, 0.7)), [lat, lng] = place(city), tag = pick(S.tag);
    const c = { id: uuid(), owner_id: owner.id, name, tagline: tag.charAt(0).toUpperCase() + tag.slice(1), industry: sector, city, stage, team, created, lat, lng, slug: slug(name), sector, listed: false };
    c.description = sub(pick(T.COMPANY_DESC), { city, year: new Date(created).getUTCFullYear(), tag, n: int(3, 40), name, sector, stage_word: stage === 'operating' ? 'established' : stage, team });
    companies.push(c);
  }
  const listed = LISTED.map((x) => { const [lat, lng] = anchorOf(x.city)[0]; return { id: uuid(), owner_id: marketOwner.id, name: x.name, ticker: x.symbol, industry: x.sector, city: x.city, lat, lng, listed: true, created: startMs, slug: slug(x.name), symbol: x.symbol }; });
  const byOwner = new Map(); for (const c of companies) { if (!byOwner.has(c.owner_id)) byOwner.set(c.owner_id, c); }

  // ---- table rows: auth users, profiles
  const avatarIdx = () => int(0, AVATARS - 1);
  for (const u of users) {
    add('auth_users', { id: u.id, instance_id: '00000000-0000-0000-0000-000000000000', aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: iso(u.created), raw_app_meta_data: { provider: 'email', providers: ['email'], demo: true }, raw_user_meta_data: { full_name: u.name, demo: true }, is_anonymous: false, created_at: iso(u.created), updated_at: iso(u.created) });
    const own = byOwner.get(u.id), S = SECTORS[own?.sector ?? pick(sectorNames)], sectorName = own?.sector ?? pick(sectorNames);
    const headline = u === marketOwner ? 'Public market data for demo use' : sub(pick(T.HEADLINES[u.type]), { city: u.city, sector: sectorName, company: own?.name ?? 'a new venture' }).slice(0, 140);
    add('profiles', { id: u.id, full_name: u.name, username: u.username, headline, bio: u === marketOwner ? 'Technical owner of the listed-company rows. Not a real person.' : sub(pick(T.BIOS), { sector: sectorName, city: u.city }), location: u.city + ', India', skills: [...new Set(Array.from({ length: int(2, 5) }, () => pick(S.skills)))], open_to: [...new Set(Array.from({ length: int(0, 3) }, () => pick(['Jobs', 'Co-founding', 'Investing', 'Mentoring', 'Freelance', 'Partnerships'])))], avatar_path: u === marketOwner ? null : `demo/avatars/a${avatarIdx()}.png`, account_type: u.type, kyc_verified: false, role: 'user', plan: chance(0.9) ? 'free' : pick(['pro', 'business']), created_at: iso(u.created), is_demo: true, show_investor_count: u.type === 'investor' && chance(0.4) });
  }
  const profile = new Map(T_.profiles.map((p) => [p.id, p]));
  const uById = new Map(users.map((u) => [u.id, u]));

  // ---- companies rows
  for (const c of companies) add('companies', { id: c.id, owner_id: c.owner_id, name: c.name, tagline: c.tagline.slice(0, 140), description: c.description.slice(0, 3000), industry: c.industry, city: c.city, website: `https://${c.slug}.example`, logo_path: `demo/logos/${c.slug}.png`, stage: c.stage, team_size: c.team, status: 'approved', verified: chance(0.3), created_at: iso(c.created), is_demo: true, ticker: null, listed: false, lat: c.lat, lng: c.lng });
  for (const c of listed) add('companies', { id: c.id, owner_id: c.owner_id, name: c.name, tagline: `Listed on NSE: ${c.ticker}`, description: `${c.name} is listed on the National Stock Exchange of India (NSE: ${c.ticker}) in the ${c.industry} sector. Head office: ${c.city}. Share prices and quarterly results on this page come from public sources. This page is demo data and is not endorsed by the company.`, industry: c.industry.slice(0, 40), city: c.city, website: '', logo_path: `demo/logos/${c.slug}.png`, stage: 'operating', team_size: null, status: 'approved', verified: false, created_at: iso(c.created), is_demo: true, ticker: c.ticker, listed: true, lat: c.lat, lng: c.lng });

  // ---- KYC mix (no ID numbers anywhere; the document file does not exist)
  for (const u of people) if (chance(0.4)) {
    const st = wpick([['approved', 70], ['pending', 20], ['rejected', 10]]), sub_at = u.created + int(1, 30) * DAY;
    if (sub_at > now) continue;
    add('kyc_requests', { user_id: u.id, legal_name: u.name, dob: `${int(1972, 2004)}-${String(int(1, 12)).padStart(2, '0')}-${String(int(1, 28)).padStart(2, '0')}`, id_type: wpick([['pan', 60], ['passport', 15], ['driving_licence', 15], ['voter_id', 10]]), doc_path: `demo/${u.id}/kyc-demo.txt`, status: st, review_note: st === 'rejected' ? 'Photo was unclear. Please upload a clearer copy.' : '', reviewed_at: st === 'pending' ? null : iso(Math.min(now, sub_at + int(1, 4) * DAY)), submitted_at: iso(sub_at), is_demo: true });
    if (st === 'approved') profile.get(u.id).kyc_verified = true;
  }

  // ---- graph: follows, connections
  const seenF = new Set();
  const allCompanies = [...companies, ...listed];
  for (const u of people) for (let k = 0, n = int(1, 11); k < n; k++) { const c = chance(0.8) ? pick(companies) : pick(listed), key = u.id + c.id; if (seenF.has(key)) continue; seenF.add(key); add('follows', { user_id: u.id, company_id: c.id, created_at: iso(between(Math.max(u.created, c.created), now, 0.7)), is_demo: true }); }
  const seenC = new Set(), nConn = N(46000);
  for (let k = 0; k < nConn * 1.3 && (T_.connections?.length ?? 0) < nConn; k++) {
    const x = pick(people), y = pick(people);
    if (x === y) continue; const key = x.id < y.id ? x.id + y.id : y.id + x.id; if (seenC.has(key)) continue; seenC.add(key);
    add('connections', { id: uuid(), requester_id: x.id, addressee_id: y.id, status: wpick([['accepted', 87], ['pending', 9], ['declined', 4]]), created_at: iso(between(Math.max(x.created, y.created), now, 0.7)), is_demo: true });
  }

  // ---- posts, reactions, comments
  const nPosts = N(40000), weightedUser = () => people[Math.min(people.length - 1, Math.floor(people.length * Math.pow(rnd(), 1.6)))];
  const posts = [];
  for (let i = 0; i < nPosts; i++) {
    const u = weightedUser(), topic = wpick([['general', 30], ['business', 25], ['finance', 18], ['opportunity', 15], ['network', 12]]), own = byOwner.get(u.id);
    const sector = own?.sector ?? pick(sectorNames);
    const body = sub(pick(T.POSTS[topic]), { city: u.city, sector, n: int(2, 9), m: int(1, 9), pct: int(8, 65), month: pick(T.MONTHS), role: pick(T.ROLES) });
    const row = { id: uuid(), author_id: u.id, company_id: own && chance(0.3) ? own.id : null, topic, body, image_paths: contentImages.length && chance(0.22) ? [pick(contentImages)] : [], created_at: iso(between(u.created + DAY, now - 3600e3, 0.55)), is_demo: true };
    posts.push(row); add('posts', row);
  }
  const seenR = new Set(), nReact = N(120000);
  for (let k = 0; k < nReact; k++) { const p = posts[Math.floor(posts.length * Math.pow(rnd(), 1.5))], u = pick(people), key = p.id + u.id; if (seenR.has(key) || p.author_id === u.id) continue; seenR.add(key); add('reactions', { post_id: p.id, user_id: u.id, kind: wpick([['like', 70], ['insightful', 14], ['celebrate', 10], ['support', 6]]), created_at: iso(Math.min(now, Date.parse(p.created_at) + int(1, 6000) * 60000)), is_demo: true }); }
  for (let k = 0, nC = N(50000); k < nC; k++) { const p = posts[Math.floor(posts.length * Math.pow(rnd(), 1.5))], u = pick(people); add('comments', { id: uuid(), post_id: p.id, user_id: u.id, body: sub(pick(T.COMMENTS), { city: u.city, sector: pick(sectorNames) }), created_at: iso(Math.min(now, Date.parse(p.created_at) + int(5, 4000) * 60000)), is_demo: true }); }

  // ---- communities
  const nComm = Math.min(COMMUNITY_NAMES.length, N(50)), commIds = [];
  for (let i = 0; i < nComm; i++) {
    const creator = pick([...founders, ...investors]), id = uuid(); commIds.push(id);
    add('communities', { id, created_by: creator.id, name: COMMUNITY_NAMES[i], description: pick(T.COMMUNITY_DESC), created_at: iso(between(startMs, now - 30 * DAY, 0.8)), is_demo: true });
    const seen = new Set([creator.id]); add('community_members', { community_id: id, user_id: creator.id, joined_at: iso(creator.created + DAY), is_demo: true });
    for (let k = 0, n = Math.round(int(60, 600) * Math.min(1, scale * 2)); k < n; k++) { const u = pick(people); if (seen.has(u.id)) continue; seen.add(u.id); add('community_members', { community_id: id, user_id: u.id, joined_at: iso(between(u.created, now, 0.7)), is_demo: true }); }
  }

  // ---- wallet ledger (demo money). Events are queued, then replayed in time order so no balance ever goes negative.
  const q = new Map(); const queue = (u, ts, kind, delta, note = '', cp = '') => { if (!q.has(u)) q.set(u, []); q.get(u).push({ ts, kind, delta, note, cp }); };

  // ---- events and tickets
  const nEvents = N(150);
  for (let i = 0; i < nEvents; i++) {
    const org = pick([...founders, ...investors]), city = chance(0.25) ? 'Online' : wpick(HUBS), online = city === 'Online', kind = pick(EVENT_KINDS);
    const starts = between(startMs + 30 * DAY, now + 120 * DAY, 1), price = pick([0, 0, 0, 199, 299, 499, 999, 1500]), cap = pick([40, 60, 100, 150, 300, 500]);
    const id = uuid(), past = starts < now, ownerCity = online ? 'online' : city;
    add('events', { id, created_by: org.id, title: `${kind}${online ? '' : ' · ' + city}`.slice(0, 120), description: sub(pick(T.EVENT_DESC), { n: int(2, 9) }), starts_at: iso(starts), venue: online ? 'Online' : pick(VENUES[city] ?? [`${city} Co-work Hub`]), online, capacity: cap, price_rupees: price, kind: 'event', cover_path: contentImages.length ? pick(contentImages) : null, recap: past ? 'A good turnout and lively questions. Slides and notes were shared with all attendees.' : '', recording_url: '', created_at: iso(Math.max(org.created + DAY, starts - int(20, 90) * DAY)), is_demo: true });
    const seen = new Set(); const n = Math.min(cap, int(10, Math.round(60 * Math.max(0.3, scale * 2))) + (price === 0 ? 20 : 0));
    for (let k = 0; k < n; k++) { const u = pick(people); if (seen.has(u.id) || u.id === org.id) continue; const at = Math.max(u.created + DAY, starts - int(1, 25) * DAY); if (at > Math.min(now, starts)) continue; seen.add(u.id);
      add('registrations', { event_id: id, user_id: u.id, remind: chance(0.7), paid_paise: price * 100, ticket_code: `DEMO-${hex(8).toUpperCase()}`, created_at: iso(at), is_demo: true });
      if (price > 0) { queue(u.id, at, 'ticket', -price * 100, `Ticket: ${kind}`.slice(0, 140), 'Event ticket'); queue(org.id, at, 'ticket_sale', price * 100, 'Ticket sale', 'Event ticket'); } }
  }

  // ---- ideas, campaigns, pledges
  for (let i = 0, n = N(400); i < n; i++) {
    const u = chance(0.6) ? pick(founders) : pick(people), sector = pick(sectorNames), city = u.city, ctx = { sector, city, n: int(2, 9) };
    const title = pick([`A simple ${sector} tool for small shops in ${city}`, `Fair-price ${sector} marketplace for ${city}`, `WhatsApp-first assistant for ${sector} teams`, `Affordable ${sector} services for tier-2 cities`, `Weekly insights dashboard for ${sector} founders`, `${sector} for first-time customers in ${city}`]);
    const id = uuid(); add('ideas', { id, created_by: u.id, title: title.slice(0, 120), problem: sub(pick(T.IDEA.problem), ctx), solution: sub(pick(T.IDEA.solution), ctx), details: '', category: sector.slice(0, 40), needs: [...new Set(Array.from({ length: int(1, 3) }, () => pick(T.IDEA.needs)))], status: wpick([['open', 72], ['shortlisted', 14], ['closed', 14]]), created_at: iso(between(u.created + DAY, now, 0.6)), is_demo: true });
    const seen = new Set([u.id]); for (let k = 0, m = int(0, 14); k < m; k++) { const x = chance(0.5) ? pick(investors) : pick(people); if (seen.has(x.id)) continue; seen.add(x.id); add('idea_interests', { idea_id: id, user_id: x.id, note: chance(0.3) ? 'Interesting idea, happy to talk.' : '', created_at: iso(between(x.created + DAY, now, 0.6)), is_demo: true }); }
  }
  for (let i = 0, n = N(120); i < n; i++) {
    const c = pick(companies), cid = uuid(), created = between(Math.max(c.created + 30 * DAY, startMs + 60 * DAY), now - 5 * DAY, 0.8), closes = created + int(30, 120) * DAY, closed = closes < now;
    const minT = pick([10000, 25000, 50000, 100000]), target = pick([500000, 1000000, 2500000, 5000000, 10000000]), outcome = closed ? (chance(0.55) ? 'released' : 'refunded') : 'held';
    add('campaigns', { id: cid, company_id: c.id, title: `${c.name}: ${pick(['Seed', 'Growth', 'Expansion', 'Bridge'])} round`.slice(0, 100), summary: sub(pick(T.CAMPAIGN), { n: int(2, 6), city: c.city }), target_rupees: target, min_ticket: minT, closes_on: iso(closes).slice(0, 10), status: closed ? 'closed' : 'open', created_at: iso(created), is_demo: true });
    const seen = new Set([c.owner_id]); for (let k = 0, m = int(5, Math.round(45 * Math.max(0.3, scale * 2))); k < m; k++) { const x = chance(0.55) ? pick(investors) : pick(people); if (seen.has(x.id)) continue; seen.add(x.id); const amt = minT * int(1, 5), at = Math.max(x.created + DAY, created + int(0, 20) * DAY); if (at > Math.min(now, closes)) continue;
      add('campaign_interests', { campaign_id: cid, user_id: x.id, amount_rupees: amt, paid_paise: amt * 100, settled: outcome, note: '', created_at: iso(at), is_demo: true });
      queue(x.id, at, 'pledge', -amt * 100, `Pledge: ${c.name}`.slice(0, 140), c.name);
      if (outcome === 'released') queue(c.owner_id, Math.min(now - 1, closes), 'pledge_in', amt * 100, `Round closed: ${c.name}`.slice(0, 140), x.name);
      if (outcome === 'refunded') queue(x.id, Math.min(now - 1, closes), 'refund', amt * 100, `Round did not close: ${c.name}`.slice(0, 140), c.name); }
  }

  // ---- jobs & applications (incl. Work & Earn gigs)
  const jobs = [];
  for (let i = 0, n = N(600); i < n; i++) {
    const c = pick(companies), kind = wpick([['job', 55], ['internship', 20], ['gig', 25]]), id = uuid(), created = between(Math.max(c.created, startMs), now - DAY, 0.45), closes = created + int(20, 75) * DAY;
    const title = pick(JOB_TITLES[kind]); jobs.push({ id, created, c });
    add('jobs', { id, company_id: c.id, title, description: sub(pick(kind === 'gig' ? T.GIG_DESC : T.JOB_DESC), { city: c.city, n: int(3, 14) }), kind, work_mode: kind === 'gig' ? 'remote' : pick(['remote', 'onsite', 'hybrid']), location: c.city, pay: pick(PAY[kind]), closes_on: iso(closes).slice(0, 10), is_open: closes > now && chance(0.9), created_at: iso(created), is_demo: true });
  }
  const seenA = new Set();
  for (let k = 0, n = N(4000); k < n; k++) { const j = pick(jobs), u = pick(people), key = j.id + u.id; if (seenA.has(key) || u.id === j.c.owner_id) continue; seenA.add(key); const at = Math.max(j.created + DAY, u.created + DAY); if (at > now) continue; add('applications', { id: uuid(), job_id: j.id, applicant_id: u.id, note: chance(0.5) ? 'I would love to contribute. Resume available on request.' : '', status: wpick([['applied', 40], ['screening', 22], ['interview', 14], ['offer', 5], ['hired', 5], ['rejected', 14]]), created_at: iso(at), updated_at: iso(Math.min(now, at + int(0, 20) * DAY)), is_demo: true }); }

  // ---- personal investments (demo, user-recorded) with valuations
  for (const u of investors.concat(people.filter(() => chance(0.07)))) for (let k = 0, n = u.type === 'investor' ? int(2, 6) : int(1, 2); k < n; k++) {
    const mf = chance(0.25), c = pick(companies), amount = pick([25000, 50000, 100000, 250000, 500000, 1000000]) * (mf ? 0.2 : 1), when = between(u.created + 2 * DAY, now - 20 * DAY, 0.7), id = uuid();
    add('investments', { id, user_id: u.id, name: mf ? 'Large-cap index fund (example)' : c.name, company_id: mf ? null : c.id, category: mf ? 'Mutual fund' : 'Private company', stage: mf ? '' : c.stage, sector: mf ? 'Diversified' : c.industry, amount, invested_on: iso(when).slice(0, 10), risk: mf ? 'medium' : pick(['medium', 'high']), notes: '', created_at: iso(when), is_demo: true });
    let v = amount, day = when; for (let m = 1, steps = int(1, 4); m <= steps; m++) { day += int(40, 140) * DAY; if (day > now) break; v = Math.max(0, v * (mf ? 1 + (rnd() - 0.3) * 0.08 : 0.7 + rnd() * 0.9)); add('valuations', { id: uuid(), investment_id: id, valued_on: iso(day).slice(0, 10), value: Math.round(v), is_demo: true }); }
  }

  // ---- ordinary wallet traffic, then replay the ledger
  const walletUsers = people.filter(() => chance(0.6));
  for (const u of walletUsers) {
    queue(u.id, u.created + int(1, 20) * DAY, 'add', pick([100000, 250000, 500000, 1000000, 2500000]), 'Added demo money', 'Demo top-up');
    for (let k = 0, n = int(0, 10); k < n; k++) { const at = between(u.created + 2 * DAY, now - DAY, 0.7), r = rnd(); if (r < 0.45) queue(u.id, at, 'add', pick([50000, 100000, 200000, 500000]), 'Added demo money', 'Demo top-up'); else if (r < 0.7) queue(u.id, at, 'withdraw', -pick([20000, 50000, 100000]), 'Demo transfer to bank', 'Demo bank'); else { const v = pick(walletUsers); if (v.id === u.id) continue; const amt = pick([10000, 25000, 50000, 100000]), at2 = Math.max(at, v.created + 3 * DAY); queue(u.id, at2, 'send', -amt, 'Sent', v.name); queue(v.id, at2, 'receive', amt, 'Received', u.name); } }
  }
  const CAP = 250000000;
  for (const [uid, list] of q) {
    list.sort((x, y) => x.ts - y.ts); let bal = 0; const u = uById.get(uid); const first = Math.max(u.created + DAY, list[0].ts - DAY);
    const out = [];
    for (const e of list) {
      let ts = Math.max(e.ts, first);
      if (e.delta < 0 && bal + e.delta < 0) { const need = -(bal + e.delta), topup = Math.ceil(need / 100000) * 100000 + 100000; bal += topup; out.push({ ts, kind: 'add', delta: topup, note: 'Added demo money', cp: 'Demo top-up', bal }); }
      if (bal + e.delta > CAP) continue;
      bal += e.delta; out.push({ ts, kind: e.kind, delta: e.delta, note: e.note, cp: e.cp, bal });
    }
    add('wallets', { user_id: uid, balance_paise: bal, holder_name: u.name.slice(0, 80), frozen: false, created_at: iso(first), is_demo: true });
    for (const e of out) add('wallet_entries', { user_id: uid, kind: e.kind, amount_paise: e.delta, balance_after: e.bal, counterparty: (e.cp || '').slice(0, 80), note: (e.note || '').slice(0, 140), created_at: iso(Math.min(e.ts, now)), is_demo: true });
  }

  // ---- image manifest (files are made by images.mjs)
  const images = { avatars: Array.from({ length: AVATARS }, (_, i) => ({ path: `demo/avatars/a${i}.png`, seed: `dedro-demo-${seed}-${i}` })), logos: allCompanies.map((c) => ({ path: `demo/logos/${c.slug}.png`, name: c.name })) };
  return { tables: T_, images, listed, companies };
}

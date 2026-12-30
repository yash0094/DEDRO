// DEDRO Pulse + Motion: formats, feed ranking, and the pause-to-interact rule. Pure functions, no network, so they can be tested.

export type Format = 'update' | 'video' | 'story' | 'article' | 'knowledge' | 'poll' | 'compare' | 'discussion' | 'infographic' | 'showcase' | 'opportunity' | 'intel';

/** [id, label, one-line help]. "video" is made in the Motion composer, so it is listed separately. */
export const FORMATS: [Format, string, string][] = [
  ['update', 'Update', 'A short business update'],
  ['story', 'Founder story', 'The story behind a company or a decision'],
  ['article', 'Visual article', 'A longer piece with a cover image'],
  ['knowledge', 'Knowledge drop', 'One thing worth knowing, in a few lines'],
  ['poll', 'Poll', 'Ask the community (2 to 4 options)'],
  ['compare', 'This or that', 'Two options side by side'],
  ['discussion', 'Discussion', 'A question to talk about'],
  ['infographic', 'Infographic', 'A picture or chart with a short caption'],
  ['showcase', 'Company showcase', 'Show what your company does'],
  ['opportunity', 'Opportunity', 'A job, deal, partnership or call for help'],
  ['intel', 'Industry intelligence', 'A market note or trend'],
];
export const FORMAT_LABEL: Record<string, string> = { video: 'Motion', ...Object.fromEntries(FORMATS.map(([k, l]) => [k, l])) };

export const MAX_VIDEO_SECONDS = 45;
export const MAX_VIDEO_BYTES = 40 * 1024 * 1024;
export const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];

/** Checks a chosen video before it is uploaded. Returns a sentence when something is wrong, otherwise null. */
export function videoProblem(v: { mime: string | null | undefined; bytes: number | null | undefined; seconds: number | null | undefined }): string | null {
  if (!v.mime || !VIDEO_TYPES.includes(v.mime)) return 'Please choose an MP4, WebM or MOV video.';
  if (v.bytes != null && v.bytes > MAX_VIDEO_BYTES) return `Videos must be ${MAX_VIDEO_BYTES / 1048576} MB or smaller.`;
  if (v.seconds != null && v.seconds > MAX_VIDEO_SECONDS + 0.5) return `Videos can be up to ${MAX_VIDEO_SECONDS} seconds.`;
  return null;
}

/** #tags typed in a post, lower-case, 2 to 24 letters/numbers/underscore, at most 5, no repeats. */
export function parseTags(text: string): string[] {
  const out: string[] = [];
  for (const m of text.toLowerCase().matchAll(/#([a-z0-9_]{2,24})/g)) if (!out.includes(m[1])) out.push(m[1]);
  return out.slice(0, 5);
}

// ---------- Pause to interact (DEDRO Motion) ----------
// While a video plays NOTHING but the picture is shown. One tap pauses and reveals the actions. One tap again resumes and hides them.
// Swiping to another video always starts it playing with the actions hidden.
export type MotionState = { index: number; paused: boolean };
export type MotionAction = { type: 'tap' } | { type: 'go'; index: number } | { type: 'blur' } | { type: 'resume' };
export const motionStart: MotionState = { index: 0, paused: false };
export function motionReducer(s: MotionState, a: MotionAction): MotionState {
  switch (a.type) {
    case 'tap': return { ...s, paused: !s.paused };
    case 'go': return a.index === s.index ? s : { index: a.index, paused: false };
    case 'blur': return { ...s, paused: true };     // the app went to the background: pause and show the actions
    case 'resume': return { ...s, paused: false };
  }
}
/** The actions (like, comment, creator, text…) are visible ONLY while paused. */
export const controlsVisible = (s: MotionState) => s.paused;

// ---------- Ranking the Pulse stream ----------
export type Rankable = { id: string; author_id: string; format: string; topic: string; tags: string[]; created_at: string; likes: number; comments: number; held?: boolean };
export type Signals = {
  now: number;
  followed: Set<string>;                 // creators the person follows
  topics: Record<string, number>;       // topic -> how often they liked or saved it (0 when they have not done so)
  seen: Set<string>;                    // posts already watched (only filled when the person opted in)
  hidden: Set<string>;
  bookmarks: Set<string>;
};

/** Load shared feed preferences once, then use the same snapshot for every lane. */
export async function loadLanesWithSignals<F, R>(
  getSignals: () => Promise<Signals>,
  filters: readonly F[],
  loadLane: (filter: F, signals: Signals) => Promise<R>,
): Promise<R[]> {
  const signals = await getSignals();
  return Promise.all(filters.map((filter) => loadLane(filter, signals)));
}

/** Higher is better. Uses only things the person chose: follows, likes and saves, freshness. No hidden engagement bait. */
export function score(p: Rankable, s: Signals): number {
  const ageH = Math.max(0, (s.now - Date.parse(p.created_at)) / 3600000);
  const fresh = 40 * Math.exp(-ageH / 36);                         // half-life of about a day and a half
  const follow = s.followed.has(p.author_id) ? 30 : 0;
  const interest = Math.min(20, (s.topics[p.topic] ?? 0) * 4) + Math.min(10, p.tags.reduce((n, t) => n + (s.topics['#' + t] ?? 0), 0) * 3);
  const quality = Math.min(10, Math.log2(1 + p.likes + 2 * p.comments) * 2);  // a small nudge, capped so popularity cannot take over
  const seen = s.seen.has(p.id) ? -35 : 0;
  return fresh + follow + interest + quality + seen;
}

/** Orders posts by score, then spreads them out: the same creator or format is not shown twice in a row when something else is nearly as good. */
export function rank<T extends Rankable>(posts: T[], s: Signals): T[] {
  const pool = posts.filter((p) => !p.held && !s.hidden.has(p.id)).map((p) => ({ p, v: score(p, s) })).sort((a, b) => b.v - a.v || a.p.id.localeCompare(b.p.id));
  const out: T[] = [];
  while (pool.length) {
    const last = out[out.length - 1], prev = out[out.length - 2];
    let pick = 0;
    for (let i = 0; i < Math.min(pool.length, 6); i++) {
      const c = pool[i].p;
      const clash = last && (c.author_id === last.author_id || (c.format === last.format && prev && c.format === prev.format));
      if (!clash && pool[i].v >= pool[0].v - 15) { pick = i; break; }
    }
    out.push(pool.splice(pick, 1)[0].p);
  }
  return out;
}

/** Turns "likes and saves" into topic weights. Tags are stored as "#tag". */
export function topicWeights(liked: { topic: string; tags: string[] }[]): Record<string, number> {
  const w: Record<string, number> = {};
  for (const p of liked) { w[p.topic] = (w[p.topic] ?? 0) + 1; for (const t of p.tags) w['#' + t] = (w['#' + t] ?? 0) + 1; }
  return w;
}

export const compact = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(/\.0$/, '')}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}K` : String(n));

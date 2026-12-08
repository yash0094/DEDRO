/**
 * Home feed ranking v1. Plain rules, no machine learning yet:
 *  - fresh posts score higher (fades over ~1.5 days)
 *  - companies you follow get a big boost
 *  - companies whose posts you liked before get a smaller boost
 *  - ventures and announcements get a tiny boost
 *  - then we spread companies out so one company never fills the screen
 * Learning from behaviour (v2) comes later, once real usage data exists.
 */
export type Rankable = { id: string; company_id: string; created_at: string; label: string };

export type RankSignals = { following: Set<string>; likedCompanies: Set<string>; now?: number };

export function scorePost(p: Rankable, sig: RankSignals): number {
  const now = sig.now ?? Date.now();
  const hours = Math.max(0, (now - new Date(p.created_at).getTime()) / 36e5);
  let score = 40 * Math.exp(-hours / 36);
  if (sig.following.has(p.company_id)) score += 35;
  if (sig.likedCompanies.has(p.company_id)) score += 15;
  if (p.label === 'venture') score += 4;
  if (p.label === 'announcement') score += 3;
  return score;
}

export function rankPosts<T extends Rankable>(posts: T[], sig: RankSignals): T[] {
  const left = posts.map((p) => ({ p, s: scorePost(p, sig) }));
  const out: T[] = [];
  while (left.length) {
    const recent = new Set(out.slice(-2).map((x) => x.company_id));
    let best = 0;
    let bestScore = -Infinity;
    left.forEach((x, i) => {
      const s = x.s - (recent.has(x.p.company_id) ? 12 : 0);
      if (s > bestScore) { bestScore = s; best = i; }
    });
    out.push(left.splice(best, 1)[0].p);
  }
  return out;
}

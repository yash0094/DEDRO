/** CREDO rules kept as plain functions so they can be tested. */
export type ConnectState = 'connect' | 'pending' | 'incoming' | 'connected' | 'declined';
export type Con = { status: string; requester_id: string } | null | undefined;

/** What the Connect button should say, from the viewer's side. */
export function connectState(con: Con, viewer: string): ConnectState {
  if (!con) return 'connect';
  if (con.status === 'accepted') return 'connected';
  if (con.status === 'declined') return 'declined';
  return con.requester_id === viewer ? 'pending' : 'incoming';
}
export const CONNECT_LABEL: Record<ConnectState, string> = { connect: 'Connect', pending: 'Request pending', incoming: 'Accept request', connected: 'Connected', declined: 'Request declined' };

/** The INVESTORS number: the owner always sees it in their own view; visitors only when the owner turned it on. null = draw nothing. */
export function investorsShown(count: number | null, o: { own: boolean; publicView: boolean; enabled: boolean }): number | null {
  if (count === null) return null;
  if (o.own && !o.publicView) return count;
  return o.enabled ? count : null;
}

export type ProfileCounts = { posts: number; network: number; connected: number };
export const parseCounts = (j: unknown): ProfileCounts => {
  const o = (j && typeof j === 'object' ? j : {}) as Record<string, unknown>;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v) || 0);
  return { posts: n(o.posts), network: n(o.network), connected: n(o.connected) };
};
/** Compact count for tiles: 1.2K, 3.4M. */
export function short(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1e6) return (Math.round(n / 100) / 10).toString().replace(/\.0$/, '') + 'K';
  return (Math.round(n / 1e5) / 10).toString().replace(/\.0$/, '') + 'M';
}

export type GridTab = 'posts' | 'videos' | 'saved' | 'documents';
export const DOC_FORMATS = ['article', 'knowledge', 'infographic', 'intel'];
/** Tabs a viewer may see. SAVED is private: only the owner, and not in the public preview. */
export function tabsFor(own: boolean, publicView: boolean): [GridTab, string][] {
  const base: [GridTab, string][] = [['posts', 'POSTS'], ['videos', 'VIDEOS']];
  if (own && !publicView) base.push(['saved', 'SAVED']);
  base.push(['documents', 'DOCUMENTS']);
  return base;
}

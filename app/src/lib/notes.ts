/** Research notes: kinds, starter templates, filtering. Pure functions, tested in notes.test.ts. */
export type NoteKind = 'note' | 'thesis' | 'report' | 'journal';
export const KINDS: [NoteKind, string][] = [['note', 'Note'], ['thesis', 'Thesis'], ['report', 'Report'], ['journal', 'Journal']];
export const kindLabel = (k: string) => KINDS.find(([x]) => x === k)?.[1] ?? 'Note';

/** Starter text for a new note. These are headings to fill in, not content about any company. */
export const TEMPLATES: Record<NoteKind, string> = {
  note: '',
  thesis: 'Why this company or asset\n\nWhat has to be true\n\nWhat would change my mind\n\nHow much I would put in, and why\n',
  report: 'Business and product\n\nMarket and competitors\n\nTeam\n\nNumbers (revenue, margin, growth)\n\nRisks\n\nOpen questions\n',
  journal: 'What I decided today\n\nWhy\n\nWhat I expect to happen\n\nHow I will know I was wrong\n',
};

export type NoteLike = { title: string; body: string; kind: string; folder: string; symbol?: string | null };
export function filterNotes<T extends NoteLike>(list: T[], f: { kind: NoteKind | 'all'; folder: string; text: string }): T[] {
  const q = f.text.trim().toLowerCase();
  return list.filter((n) => (f.kind === 'all' || n.kind === f.kind) && (!f.folder || n.folder === f.folder)
    && (!q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q) || (n.symbol ?? '').toLowerCase().includes(q)));
}
export const folderNames = (list: { folder: string }[]): string[] => [...new Set(list.map((n) => n.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b));

/** A note as plain text for download or copy. */
export const noteText = (n: { title: string; kind: string; folder: string; symbol?: string | null; body: string }) =>
  [n.title, `${kindLabel(n.kind)}${n.folder ? ' · ' + n.folder : ''}${n.symbol ? ' · ' + n.symbol : ''}`, '', n.body].join('\n');

/** Safe file name from a title: letters, digits, spaces, dots, dashes, underscores only. */
export const fileName = (title: string, ext = 'txt') => (title.replace(/[^\p{L}\p{N} ._-]+/gu, '').trim().slice(0, 60) || 'note') + '.' + ext;

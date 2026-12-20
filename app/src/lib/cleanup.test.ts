import { test } from 'node:test';
import assert from 'node:assert/strict';
import { purgeCleanup, RESUME_TYPES } from './cleanup.ts';

// A tiny pretend Supabase: a list table plus a storage bucket.
function fake({ list, removeError = null, selectError = null }: { list: { id: number; bucket: string; path: string }[]; removeError?: unknown; selectError?: unknown }) {
  const removed: string[] = []; const cleared: number[] = [];
  return {
    removed, cleared,
    client: {
      from: (t: string) => { assert.equal(t, 'file_cleanup');
        return { select: () => ({ limit: async () => ({ data: selectError ? null : list, error: selectError }) }), delete: () => ({ in: async (_c: string, ids: number[]) => { cleared.push(...ids); return { error: null }; } }) }; },
      storage: { from: (b: string) => ({ remove: async (paths: string[]) => { if (!removeError) removed.push(...paths.map((p) => b + ':' + p)); return { error: removeError }; } }) },
    },
  };
}

test('resume types are PDF and Word only', () => { assert.deepEqual(RESUME_TYPES.length, 2); assert.ok(RESUME_TYPES.includes('application/pdf')); });

test('purge deletes the real files, then clears the list', async () => {
  const f = fake({ list: [{ id: 1, bucket: 'private-docs', path: 'u/resume-a.pdf' }, { id: 2, bucket: 'private-docs', path: 'u/resume-b.pdf' }] });
  assert.equal(await purgeCleanup(f.client as any), 2);
  assert.deepEqual(f.removed, ['private-docs:u/resume-a.pdf', 'private-docs:u/resume-b.pdf']);
  assert.deepEqual(f.cleared, [1, 2]);
});

test('if the file cannot be deleted, it stays on the list to try again', async () => {
  const f = fake({ list: [{ id: 1, bucket: 'private-docs', path: 'u/resume-a.pdf' }], removeError: new Error('network') });
  assert.equal(await purgeCleanup(f.client as any), 0);
  assert.deepEqual(f.cleared, []);
});

test('empty list or a database error does nothing and never throws', async () => {
  assert.equal(await purgeCleanup(fake({ list: [] }).client as any), 0);
  assert.equal(await purgeCleanup(fake({ list: [], selectError: new Error('x') }).client as any), 0);
});

// Cleaning up private files that the database has queued for deletion (for example a resume after its application closes).
// The database cannot delete a real file by itself; purgeCleanup() does it through Supabase's Storage API, then clears the list.

export const RESUME_TYPES = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];

/** The few methods of the Supabase client we use, so this can be tested without a server. */
export type CleanupClient = {
  from: (t: string) => any;
  storage: { from: (b: string) => { remove: (paths: string[]) => Promise<{ error: unknown }> } };
};

/** Delete the real files on my "to delete" list, then clear the list. Returns how many files were removed. Never throws. */
export async function purgeCleanup(client: CleanupClient): Promise<number> {
  try {
    const { data, error } = await client.from('file_cleanup').select('id,bucket,path').limit(50);
    if (error || !data?.length) return 0;
    let removed = 0;
    for (const bucket of [...new Set((data as { bucket: string }[]).map((r) => r.bucket))]) {
      const mine = (data as { id: number; bucket: string; path: string }[]).filter((r) => r.bucket === bucket);
      const res = await client.storage.from(bucket).remove(mine.map((r) => r.path));
      if (res.error) continue;                        // keep them on the list and try again next time
      const done = await client.from('file_cleanup').delete().in('id', mine.map((r) => r.id));
      if (!done?.error) removed += mine.length;
    }
    return removed;
  } catch { return 0; }
}

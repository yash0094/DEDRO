/**
 * Was this database error caused by a table or column that has not been created yet?
 * The app deploys from GitHub before the person runs a new SQL step, so newer screens use this to say
 * "needs the latest database update" instead of showing a raw error. Any other error is NOT treated as missing.
 */
export function isMissing(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: unknown; message?: unknown };
  const code = typeof e.code === 'string' ? e.code : '';
  const msg = typeof e.message === 'string' ? e.message : '';
  if (['PGRST205', 'PGRST204', '42P01', '42703'].includes(code)) return true;
  return /could not find the .* (table|column)|relation .* does not exist|column .* does not exist|schema cache/i.test(msg);
}

export const NEEDS_UPDATE = 'This part needs the latest database update (step 10). Until it is run, the rest of DEDRO works as before.';

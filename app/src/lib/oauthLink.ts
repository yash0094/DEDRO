/**
 * Google sign-in on the phone app. After Google, Supabase sends the phone back to dedro://auth-callback
 * with the sign-in in the part after "#" (or "?"). This reads it. Pure, so it can be tested.
 */
export type Tokens = { access_token: string; refresh_token: string };

export function tokensFromUrl(url: string | null | undefined): Tokens | { error: string } | null {
  if (!url) return null;
  const parts = [url.split('#')[1] ?? '', (url.split('?')[1] ?? '').split('#')[0]];
  for (const part of parts) {
    const q = new URLSearchParams(part);
    const err = q.get('error_description') ?? q.get('error');
    if (err) return { error: err.replace(/\+/g, ' ') };
    const access_token = q.get('access_token'), refresh_token = q.get('refresh_token');
    if (access_token && refresh_token) return { access_token, refresh_token };
  }
  return null;
}

// Social links on a profile. Only https links on each platform's own website are accepted,
// so nobody can store a fake or unsafe link. The same rule is enforced again in the database.
export type SocialKey = 'x' | 'instagram' | 'linkedin';
export type Socials = Partial<Record<SocialKey, string>>;

export const PLATFORMS: { key: SocialKey; label: string; mark: string; base: string; pattern: RegExp; placeholder: string }[] = [
  { key: 'x', label: 'X', mark: 'X', base: 'https://x.com/', pattern: /^https:\/\/(www\.)?(x|twitter)\.com\/[A-Za-z0-9_./?=&%-]{1,100}$/, placeholder: '@yourhandle or link' },
  { key: 'instagram', label: 'Instagram', mark: 'IG', base: 'https://instagram.com/', pattern: /^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9_./?=&%-]{1,100}$/, placeholder: '@yourhandle or link' },
  { key: 'linkedin', label: 'LinkedIn', mark: 'in', base: 'https://www.linkedin.com/in/', pattern: /^https:\/\/([a-z]{2,3}\.)?linkedin\.com\/[A-Za-z0-9_./?=&%-]{1,100}$/, placeholder: 'your-name or link' },
];

/** Turns what a person typed (a handle or a link) into a safe link, or null if it is empty. Throws if it is not valid. */
export function normalizeSocial(key: SocialKey, raw: string): string | null {
  const p = PLATFORMS.find((x) => x.key === key)!;
  let v = raw.trim();
  if (!v) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(v) && !/^https:\/\//i.test(v)) throw new Error(`${p.label}: only https links are allowed.`);
  if (!/^https:\/\//i.test(v)) {
    v = v.replace(/^\/+/, '');
    if (/^(www\.)?[a-z0-9-]+\.[a-z]{2,}\//i.test(v)) v = `https://${v}`;   // pasted a link without https
    else v = p.base + v.replace(/^@/, '');                                   // typed just a handle
  }
  if (!p.pattern.test(v)) throw new Error(`${p.label}: that does not look like a ${p.label} link.`);
  return v;
}

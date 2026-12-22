// DEDRO e-mails: one plain, readable layout in DEDRO's colours, as HTML and as plain text. Used by the sender (send-email) and by the
// staging sandbox (scripts/email/sandbox.mjs), so what is tested is what is sent. No pictures, no tracking pixels, no outside fonts.
export type Mail = { template: string; subject: string; data: { title?: string; body?: string; link?: string }; full_name?: string | null };
const INTRO: Record<string, string> = {
  security: 'Something changed in the security of your DEDRO account.',
  application: 'There is a decision about something you sent to DEDRO.',
  membership: 'There is news about your DEDRO membership.',
  membership_ending: 'Your DEDRO plan ends soon.',
  message: 'Someone wrote to you on DEDRO.',
  event: 'There is news about your event booking.',
  complaint: 'There is news about your complaint.',
};
const OUTRO: Record<string, string> = {
  security: 'If this was not you, sign in, change your password and contact DEDRO at once.',
  complaint: 'You can follow your complaint, add information or escalate it on the Complaints page.',
};
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]!));
/** Only links inside DEDRO: a path such as /event/123, nothing else. */
const linkOf = (site: string, link?: string) => (link && /^\/[A-Za-z0-9/_?=&.%-]*$/.test(link) && !link.includes('//') ? site.replace(/\/$/, '') + link : site);

export function render(m: Mail, site = 'https://dedro.onrender.com'): { subject: string; html: string; text: string } {
  const name = (m.full_name ?? '').split(' ')[0] || 'there';
  const title = m.data.title || m.subject, body = m.data.body ?? '', url = linkOf(site, m.data.link);
  const prefs = linkOf(site, '/security');
  const subject = `${m.subject}`.slice(0, 200);
  const text = [`Hello ${name},`, '', INTRO[m.template] ?? '', '', title, body, '', `Open DEDRO: ${url}`, '', OUTRO[m.template] ?? '',
    '', `Choose which e-mails you get: ${prefs}`, 'DEDRO · The Integrated World of Business'].filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n');
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(subject)}</title></head>
<body style="margin:0;background:#050812;font-family:'Times New Roman',Times,serif;color:#F5F6F8">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#050812"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#101319;border-radius:14px">
<tr><td style="padding:22px 26px 6px;font-size:20px;letter-spacing:5px;font-weight:bold;color:#F5F6F8">DEDRO</td></tr>
<tr><td style="padding:0 26px 18px;font-size:11px;letter-spacing:2px;color:#A7ADB7">THE INTEGRATED WORLD OF BUSINESS</td></tr>
<tr><td style="padding:0 26px;font-size:16px;line-height:1.5;color:#C5D0DC">Hello ${esc(name)},<br>${esc(INTRO[m.template] ?? '')}</td></tr>
<tr><td style="padding:16px 26px 4px;font-size:19px;font-weight:bold;color:#F5F6F8">${esc(title)}</td></tr>
${body ? `<tr><td style="padding:0 26px;font-size:16px;line-height:1.5;color:#C5D0DC">${esc(body)}</td></tr>` : ''}
<tr><td style="padding:20px 26px"><a href="${esc(url)}" style="display:inline-block;background:#20D1FF;color:#050812;text-decoration:none;font-weight:bold;padding:11px 20px;border-radius:8px">Open DEDRO</a></td></tr>
${OUTRO[m.template] ? `<tr><td style="padding:0 26px 16px;font-size:14px;line-height:1.5;color:#C5D0DC">${esc(OUTRO[m.template])}</td></tr>` : ''}
<tr><td style="padding:12px 26px 22px;font-size:12px;line-height:1.5;color:#A7ADB7">You get this because you have a DEDRO account. <a href="${esc(prefs)}" style="color:#6FE0FF">Choose which e-mails you get</a>. Security e-mails and complaint answers always come.</td></tr>
</table></td></tr></table></body></html>`;
  return { subject, html, text };
}

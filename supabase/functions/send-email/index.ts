// DEDRO — e-mail sender (Supabase Edge Function). Takes what is due from the e-mail outbox, sends it, and writes down what happened.
// NOT ACTIVE until you set it up (docs/OPERATIONS.md, "E-mail"): it needs an e-mail service account (Resend has a free plan),
// the Supabase secrets RESEND_API_KEY, EMAIL_FROM (for example "DEDRO <hello@your-domain>") and SEND_EMAIL_SECRET, and a schedule.
// With EMAIL_MODE=sandbox it sends nothing and only reports what it would send.
// Safety: only the server key can take e-mails from the outbox (the database refuses everyone else), and this function only runs for a caller
// who knows SEND_EMAIL_SECRET. E-mail addresses never leave the server except to the e-mail service.
import { render } from "../_shared/email.ts";

const URL_ = Deno.env.get("SUPABASE_URL")!, KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SITE = Deno.env.get("SITE_URL") ?? "https://dedro.onrender.com";
const rpc = async (fn: string, args: unknown) => {
  const r = await fetch(`${URL_}/rest/v1/rpc/${fn}`, { method: "POST", headers: { apikey: KEY, authorization: `Bearer ${KEY}`, "content-type": "application/json" }, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${fn}: ${r.status} ${(await r.text()).slice(0, 200)}`);
  return r.json();
};

Deno.serve(async (req) => {
  const secret = Deno.env.get("SEND_EMAIL_SECRET");
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("not allowed", { status: 401 });
  const sandbox = Deno.env.get("EMAIL_MODE") === "sandbox", key = Deno.env.get("RESEND_API_KEY"), from = Deno.env.get("EMAIL_FROM");
  if (!sandbox && (!key || !from)) return Response.json({ configured: false, note: "Set RESEND_API_KEY and EMAIL_FROM, or EMAIL_MODE=sandbox." });
  const reminders = await rpc("queue_due_emails", {});
  const due = await rpc("email_take", { p_limit: 25 }) as { id: string; template: string; subject: string; data: Record<string, string>; email: string; full_name: string }[];
  let sent = 0, failed = 0;
  for (const m of due) {
    const mail = render({ template: m.template, subject: m.subject, data: m.data, full_name: m.full_name }, SITE);
    try {
      if (sandbox) { await rpc("email_done", { p_id: m.id, p_ok: true, p_provider_id: "sandbox", p_error: "" }); sent++; continue; }
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST", headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "idempotency-key": m.id },   // one key per e-mail, so a repeated request is not sent twice where the service supports it
        body: JSON.stringify({ from, to: [m.email], subject: mail.subject, html: mail.html, text: mail.text }),
      });
      const j = await r.json().catch(() => ({}));
      if (r.ok) { await rpc("email_done", { p_id: m.id, p_ok: true, p_provider_id: String(j.id ?? ""), p_error: "" }); sent++; }
      else { await rpc("email_done", { p_id: m.id, p_ok: false, p_provider_id: "", p_error: `${r.status} ${JSON.stringify(j).slice(0, 300)}` }); failed++; }
    } catch (e) { await rpc("email_done", { p_id: m.id, p_ok: false, p_provider_id: "", p_error: String(e).slice(0, 300) }).catch(() => {}); failed++; }
  }
  return Response.json({ configured: true, sandbox, reminders, taken: due.length, sent, failed });
});

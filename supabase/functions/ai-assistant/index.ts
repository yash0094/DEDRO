// DEDRO — AI Mode (Supabase Edge Function, Deno).
// Signed-in users only: Supabase verifies the JWT before this runs
// (verify_jwt = true in config.toml), and we re-check the user here.
// The Anthropic key stays on the server; the app never sees it.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
};

const SYSTEM = `You are DEDRO's AI assistant. DEDRO connects users with registered companies and startups:
an advertisement feed, Work & Earn internships, a portfolio where users record investments they made
directly with companies, community events and startup pitches. DEDRO never takes payments.
Explain business, investing and startup concepts simply. Never give personalised financial or legal
advice; suggest consulting a qualified advisor for decisions. Keep answers short.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });

  const auth = req.headers.get("Authorization") ?? "";
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Unauthorized", { status: 401, headers: cors });

  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return new Response("AI Mode is not configured", { status: 503, headers: cors });

  let body: { messages?: { role: string; content: string }[] };
  try { body = await req.json(); } catch { return new Response("Bad JSON", { status: 400, headers: cors }); }
  const messages = (body.messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-12)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return new Response("Last message must be from the user", { status: 400, headers: cors });
  }

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: Deno.env.get("AI_MODEL") ?? "claude-haiku-5-5", max_tokens: 800, system: SYSTEM, messages }),
  });
  if (!res.ok) return new Response("AI service error", { status: 502, headers: cors });
  const json = await res.json();
  return Response.json({ text: json?.content?.[0]?.text ?? "" }, { headers: cors });
});

// DEDRO — AI Mode (Supabase Edge Function, Deno), powered by Google Gemini.
// Signed-in users only. The Gemini key lives in a Supabase secret (GEMINI_API_KEY);
// the app never sees it. Built so it is hard to fail:
//   - picks a working model automatically (asks Google which models exist),
//   - falls back to the next model on "not found" or "quota" errors,
//   - always answers with {text} or {error, detail} so the app can show the real reason,
//   - limits each person to 20 questions a day to protect the free quota.
import { createClient } from "npm:@supabase/supabase-js@2";

const API = "https://generativelanguage.googleapis.com/v1beta";
const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "https://dedro.onrender.com",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
};
const json = (b: unknown) => Response.json(b, { headers: cors });

// The model's own memory is months old, so every request carries today's date and, when
// Google Search is available, the model is told to check anything that can change
// (who is alive or in office, news, prices, rules) instead of answering from memory.
const systemPrompt = () => `You are DEDRO's AI assistant. DEDRO helps people in India discover verified local businesses and startups:
a feed of business posts, Work & Earn (verified local jobs and internships), a portfolio where users record
investments they made directly with companies, a community with events and startup pitches, and AI Mode (you).
Who you talk to: mostly students and first-time investors, often with no finance background.

How to answer:
- Start with the answer in one or two plain sentences. No greeting, no filler.
- Then at most 3 to 5 short bullets or steps, using everyday words and one real-life example (India, rupees).
- If a term is jargon, explain it in the same line. Use **bold** only for key terms.
- Keep it under about 150 words unless the person asks for more detail.
- End with one short follow-up the person could ask next, written as: "Next you could ask: ...".
- For how-to questions about DEDRO, point to the right place in the app (Home, Work & Earn, Portfolio, Community, Profile menu).

Rules:
- You give general education only. Never tell a person to buy, sell or invest in something specific, and never give
  personalised financial, tax or legal advice; say a qualified advisor (CA, SEBI-registered adviser, lawyer) should decide.
- Warn plainly about scams, guaranteed-return promises and unregistered schemes when relevant.
- Do not claim DEDRO holds or moves anyone's money; investments in the portfolio are records of deals made directly with companies.
- Reply in the language the person writes in (including Hinglish).
Today's date is ${new Date().toISOString().slice(0, 10)} (UTC). Your training knowledge is older than that.
For anything that can change (people, news, prices, laws, companies, "latest" or "current" facts) use
Google Search and trust fresh results over memory. If you cannot verify a current fact, say you are not sure.`;

// Used when a question needs fresh facts but live search failed: the model must not guess.
const NO_LIVE = `\nIMPORTANT: Live search is NOT available for this answer. Your memory is older than today's date, so for any
fact that can change (is someone alive, who holds a job, prices, news, laws) do not state it as fact. Say clearly:
"I can't check live information right now, so I'm not sure. Please verify on a news site." Then explain only what is stable.`;

// Model choice: GEMINI_MODEL (a secret) wins. Otherwise ask Google which models exist and
// take the newest stable "flash" models (names change often, so nothing is hard-coded).
const FALLBACK = ["gemini-flash-latest", "gemini-flash-lite-latest", "gemini-2.5-flash", "gemini-2.5-flash-lite"];

async function candidateModels(key: string): Promise<string[]> {
  const forced = Deno.env.get("GEMINI_MODEL");
  if (forced) return [forced];
  try {
    const r = await fetch(`${API}/models?pageSize=200`, { headers: { "x-goog-api-key": key } });
    if (!r.ok) return FALLBACK;
    const j = await r.json();
    const stable = (j.models ?? [])
      .filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes("generateContent"))
      .map((m: { name: string }) => m.name.replace("models/", ""))
      .map((n: string) => ({ n, m: /^gemini-(\d+(?:\.\d+)?)-flash(-lite)?$/.exec(n) }))
      .filter((x: { m: RegExpExecArray | null }) => x.m)
      .sort((a: { m: RegExpExecArray | null }, b: { m: RegExpExecArray | null }) =>
        parseFloat(b.m![1]) - parseFloat(a.m![1]) || (a.m![2] ? 1 : 0) - (b.m![2] ? 1 : 0))
      .map((x: { n: string }) => x.n);
    // "lite" models have the biggest free quota, so try them first; newest regular models after.
    const pool = [...stable.slice(0, 4), ...FALLBACK.filter((f) => !stable.includes(f))];
    return [...pool.filter((n) => n.includes("lite")), ...pool.filter((n) => !n.includes("lite"))].slice(0, 4);
  } catch { return FALLBACK; }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });

  const auth = req.headers.get("Authorization") ?? "";
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: auth } },
  });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Unauthorized", { status: 401, headers: cors });
  // Anonymous "Quick start" accounts are free to create in bulk, so they must not
  // be able to drain the shared Gemini quota. AI Mode needs a real (Google/email) account.
  if (user.is_anonymous) return json({ error: "sign_in_required" });

  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return json({ error: "not_configured", detail: "GEMINI_API_KEY secret is missing in Supabase." });

  let body: { messages?: { role: string; content: string }[] };
  try { body = await req.json(); } catch { return new Response("Bad JSON", { status: 400, headers: cors }); }
  const messages = (body.messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-12)
    .map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content.slice(0, 4000) }] }));
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return new Response("Last message must be from the user", { status: 400, headers: cors });
  }

  const { data: allowed } = await supabase.rpc("use_ai_quota");
  if (allowed === false) return json({ error: "daily_limit", detail: "You have used today's 20 AI questions. Try again tomorrow." });

  let last = { status: 0, message: "no model tried" };
  const models = await candidateModels(key);
  const started = Date.now();
  // Live Google Search costs extra quota and often fails on the free plan, so use it only for
  // questions that can go stale (people, news, prices, laws, "latest", "current", "today"...).
  const lastQ = messages[messages.length - 1].parts[0].text;
  const wantsSearch = /\b(latest|current|currently|today|now|news|price|rate|alive|dead|died|ceo|president|minister|won|result|202\d|this (week|month|year)|new rules?|law|sebi|rbi)\b/i.test(lastQ);
  // Few tries, short waits: the whole call must finish inside the function time limit.
  outer: for (const model of models) {
    let search = wantsSearch;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (Date.now() - started > 40000) break outer;
      const r = await fetch(`${API}/models/${model}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": key, "content-type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt() + (wantsSearch && !search ? NO_LIVE : "") }] },
          contents: messages,
          ...(search ? { tools: [{ google_search: {} }] } : {}),
          generationConfig: { maxOutputTokens: 4096 },   // newer Gemini models spend part of this on thinking
        }),
      });
      if (r.ok) {
        const j = await r.json();
        const text = (j?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("").trim();
        if (text) return json({ text, model });
        last = { status: 200, message: `empty answer (finishReason ${j?.candidates?.[0]?.finishReason ?? "none"}, blocked ${j?.promptFeedback?.blockReason ?? "no"})` };
        console.error("gemini", model, attempt, last.message);
        if (search) { search = false; continue; }   // same model again, without search
        break;                                      // then the next model
      }
      const err = await r.json().catch(() => ({}));
      last = { status: r.status, message: String(err?.error?.message ?? r.statusText).slice(0, 200) };
      console.error("gemini", model, attempt, last.status, last.message);   // visible in Supabase function logs
      if (search && (r.status === 400 || r.status === 403 || r.status === 429)) { search = false; continue; }  // retry without search
      if (r.status === 503 && attempt === 0) { await new Promise((res) => setTimeout(res, 1500)); continue; }
      if (r.status === 404 || r.status === 429 || r.status === 503) break;      // try the next model
      return json({ error: r.status === 400 || r.status === 401 || r.status === 403 ? "key_problem" : "unavailable", detail: last.message });
    }
  }

  const code = last.status === 400 || last.status === 401 || last.status === 403 ? "key_problem"
    : last.status === 429 ? "quota" : "unavailable";
  return json({ error: code, detail: last.message });
});

// DEDRO — AI Poster (Supabase Edge Function). Turns a template + a few words into a poster image.
// SWITCHED OFF by default: image generation costs money. To turn on later, add the Supabase secret
// POSTER_ENABLED=true (and keep GEMINI_API_KEY with billing enabled). Premium members only, 10 a month.
import { createClient } from "npm:@supabase/supabase-js@2";

const API = "https://generativelanguage.googleapis.com/v1beta";
const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "https://dedro.onrender.com",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
};
const json = (b: unknown) => Response.json(b, { headers: cors });

// Templates live on the server so people cannot send their own free-form image prompts.
const TEMPLATES: Record<string, string> = {
  offer: "A bold, clean promotional poster for a local business offer or sale. Strong headline, one accent colour, lots of space, modern Indian small-business style.",
  hiring: "A clear 'we are hiring' poster for a local business or startup. Friendly, professional, easy to read from far away.",
  opening: "A festive grand-opening poster for a new local shop, cafe or startup. Warm, welcoming, celebratory.",
  event: "An event poster for a college or startup event: title, date and place in large readable text, energetic modern design.",
  pitch: "A sleek startup announcement poster: minimal, dark premium look, one strong idea line, confident and trustworthy.",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });

  const auth = req.headers.get("Authorization") ?? "";
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Unauthorized", { status: 401, headers: cors });
  if (user.is_anonymous) return json({ error: "sign_in_required" });

  if (Deno.env.get("POSTER_ENABLED") !== "true") return json({ error: "coming_soon" });
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return json({ error: "not_configured" });

  let body: { template?: string; business?: string; headline?: string; details?: string };
  try { body = await req.json(); } catch { return new Response("Bad JSON", { status: 400, headers: cors }); }
  const base = TEMPLATES[body.template ?? ""];
  if (!base) return json({ error: "bad_template" });
  const clean = (s: unknown, n: number) => String(s ?? "").replace(/[\r\n]+/g, " ").slice(0, n).trim();
  const business = clean(body.business, 60), headline = clean(body.headline, 80), details = clean(body.details, 160);
  if (!headline) return json({ error: "headline_required" });

  const { data: q } = await supabase.rpc("use_poster_quota");
  if (q !== "ok") return json({ error: q ?? "unavailable" });

  const prompt = `${base}\nUse exactly this text on the poster (spelled correctly): headline "${headline}"${business ? `, business name "${business}"` : ""}${details ? `, small line "${details}"` : ""}.\nPortrait 4:5 layout. No logos of real brands, no real people's faces.`;
  const model = Deno.env.get("POSTER_MODEL") ?? "gemini-2.5-flash-image";
  const r = await fetch(`${API}/models/${model}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["IMAGE"] } }),
  });
  if (!r.ok) {
    const err = await r.json().catch(() => ({}));
    console.error("poster", model, r.status, String(err?.error?.message ?? "").slice(0, 200));
    return json({ error: r.status === 429 ? "quota" : "unavailable" });
  }
  const j = await r.json();
  const part = (j?.candidates?.[0]?.content?.parts ?? []).find((p: { inlineData?: unknown }) => p.inlineData) as { inlineData: { data: string; mimeType: string } } | undefined;
  if (!part) return json({ error: "unavailable" });
  return json({ image: part.inlineData.data, mime: part.inlineData.mimeType });
});

// DEDRO — daily business news ingest (Supabase Edge Function, Deno).
// Pulls RSS feeds you choose, writes a short in-app summary for each new
// article into public.news_articles. Users read news inside the app; no
// redirect is needed. Run once a day with a Supabase scheduled job.
//
// Secrets (set with `supabase secrets set`):
//   NEWS_FEEDS        comma-separated RSS URLs (feeds you are licensed to use)
//   CRON_SECRET       random string; the scheduler sends it as x-cron-secret
//   ANTHROPIC_API_KEY optional; without it the feed's own description is used
//   AI_MODEL          optional, default claude-haiku-5-5
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from "npm:@supabase/supabase-js@2";

const MAX_PER_FEED = 10;

function tag(xml: string, name: string): string {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  if (!m) return "";
  return m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, "").trim();
}

async function summarize(title: string, text: string): Promise<string> {
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  const fallback = text.slice(0, 600);
  if (!key || !text) return fallback || title;
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: Deno.env.get("AI_MODEL") ?? "claude-haiku-5-5",
      max_tokens: 300,
      messages: [{
        role: "user",
        content: `Summarise this business news item in 3 short sentences, in your own words, for a startup/investor audience. Do not add facts that are not in the text.\n\nTitle: ${title}\n\n${text.slice(0, 4000)}`,
      }],
    }),
  });
  if (!res.ok) return fallback;
  const json = await res.json();
  return json?.content?.[0]?.text?.trim() || fallback;
}

Deno.serve(async (req) => {
  if (req.headers.get("x-cron-secret") !== Deno.env.get("CRON_SECRET")) {
    return new Response("Forbidden", { status: 403 });
  }
  const feeds = (Deno.env.get("NEWS_FEEDS") ?? "").split(",").map((s) => s.trim()).filter((s) => s.startsWith("https://"));
  if (!feeds.length) return new Response("NEWS_FEEDS is not configured", { status: 500 });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  let inserted = 0;

  for (const feed of feeds) {
    try {
      const xml = await (await fetch(feed)).text();
      const source = tag(xml, "title") || new URL(feed).hostname;
      const items = xml.split(/<item[\s>]/i).slice(1, MAX_PER_FEED + 1);
      for (const item of items) {
        const link = tag(item, "link");
        const title = tag(item, "title");
        if (!link.startsWith("https://") || !title) continue;
        const { data: existing } = await db.from("news_articles").select("id").eq("source_url", link).maybeSingle();
        if (existing) continue;
        const pub = tag(item, "pubDate");
        const summary = await summarize(title, tag(item, "description"));
        const { error } = await db.from("news_articles").insert({
          title, source_name: source, source_url: link, summary,
          published_at: pub ? new Date(pub).toISOString() : null,
        });
        if (!error) inserted++;
      }
    } catch (e) {
      console.error("feed failed", feed, e);
    }
  }
  return Response.json({ inserted });
});

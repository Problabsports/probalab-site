// Cloudflare Pages Function: /api/feed[?sport=nba|nfl][&part=full|live|history]
// Serves the ProbaLab prediction feeds from the global KV copy (when FEED_KV is bound) plus a
// 12-minute cache in each data centre. The browser reads feeds only from here; never from Supabase.
// part=live is upcoming plus games finished in the last 48 hours; part=history is finished games.
// No part (or part=full) still returns the merged season feed so existing readers keep working.
import { cachedFeedText, FEED_SPORTS, partTtl } from "../_shared/feed-cache.js";

const PARTS = new Set(["full", "live", "history"]);

const json = (body, status, cacheControl) => new Response(body, {
  status,
  headers: { "content-type": "application/json", "cache-control": cacheControl },
});

export async function onRequestGet(ctx) {
  const url = new URL(ctx.request.url);
  const sport = (url.searchParams.get("sport") || "nba").toLowerCase();
  const part = (url.searchParams.get("part") || "full").toLowerCase();
  if (!FEED_SPORTS.has(sport)) return json(JSON.stringify({ error: "unknown sport" }), 400, "no-store");
  if (!PARTS.has(part)) return json(JSON.stringify({ error: "unknown part" }), 400, "no-store");
  try {
    return json(await cachedFeedText(ctx, sport, part), 200, `public, max-age=${partTtl(part)}`);
  } catch (_) {
    return json(JSON.stringify({ error: "feed unavailable" }), 502, "no-store");
  }
}

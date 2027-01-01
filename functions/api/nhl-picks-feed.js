// Cloudflare Pages Function: /api/nhl-picks-feed
// Serves the NHL picks array from the global KV copy (when FEED_KV is bound) plus a 12-minute
// cache in each data centre. The mini (ledger_lib/probalab.py NHL_FEED_URLS) reads this first
// and falls back to Supabase direct. The JSON shape is unchanged.
import { cachedNhlText, FEED_TTL } from "../_shared/feed-cache.js";

const headers = (cacheControl) => ({
  "content-type": "application/json; charset=utf-8",
  "cache-control": cacheControl,
  "access-control-allow-origin": "*",
});

export async function onRequestGet(ctx) {
  try {
    return new Response(await cachedNhlText(ctx), { status: 200, headers: headers(`public, max-age=${FEED_TTL}`) });
  } catch (_) {
    return new Response(JSON.stringify({ error: "feed unavailable" }), { status: 502, headers: headers("no-store") });
  }
}

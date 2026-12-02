// Cloudflare Pages Function: /api/nhl-picks-feed   (EGRESS-20261202)
// Edge-cached pass-through of the Supabase nhl-picks-feed Edge Function: the SAME JSON array, unchanged.
// The mini (ledger_lib/probalab.py NHL_FEED_URLS) reads this first and falls back to Supabase direct.
const UP = "https://zwdpsereqicvzbtfrrnd.supabase.co/functions/v1/nhl-picks-feed";
const TTL = 180; // seconds, same as /api/feed

const headers = (cacheControl) => ({
  "content-type": "application/json; charset=utf-8",
  "cache-control": cacheControl,
  "access-control-allow-origin": "*",
});

export async function onRequestGet(ctx) {
  const cache = caches.default;
  const key = new Request(new URL("/api/nhl-picks-feed", ctx.request.url).toString(), { method: "GET" });
  const hit = await cache.match(key);
  if (hit) return new Response(await hit.text(), { status: 200, headers: headers(`public, max-age=${TTL}`) });
  try {
    const up = await fetch(ctx.env?.NHL_FEED_BASE || UP, {
      headers: { accept: "application/json" },
      cf: { cacheTtl: TTL, cacheEverything: true },
    });
    if (!up.ok) throw new Error(`nhl feed ${up.status}`);
    const body = await up.text();
    ctx.waitUntil(cache.put(key, new Response(body, { headers: headers(`public, max-age=${TTL}`) })));
    return new Response(body, { status: 200, headers: headers(`public, max-age=${TTL}`) });
  } catch (_) {
    return new Response(JSON.stringify({ error: "feed unavailable" }), { status: 502, headers: headers("no-store") });
  }
}

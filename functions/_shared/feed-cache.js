// Shared feed cache for NBA/NFL (and NHL picks). One global copy lives in KV, filled by the
// feed-refresh Worker. Each data centre keeps a short Cache API copy on top. Pages Functions
// never stampede Supabase on a miss: they read KV, then last-good, and only talk to Supabase
// when the KV binding is absent (local tests / before the owner finishes Cloudflare setup).

export const FEED_SPORTS = new Set(["nba", "nfl"]);
export const FEED_TTL = 720; // 12 minutes: colo reuse of each feed copy
export const HISTORY_TTL = 21600; // 6 hours: finished-game history changes rarely
export const KV_CACHE_TTL = 600; // KV's own colo cache; minimum is 30s
export const LIVE_RECENT_MS = 48 * 3600e3; // finished games stay on the live slice this long
export const FEED_UPSTREAM = "https://zwdpsereqicvzbtfrrnd.supabase.co/functions/v1/probalab-feed";
export const NHL_UPSTREAM = "https://zwdpsereqicvzbtfrrnd.supabase.co/functions/v1/nhl-picks-feed";

export const kvKey = {
  full: (sport) => `feed:${sport}:full`,
  live: (sport) => `feed:${sport}:live`,
  history: (sport) => `feed:${sport}:history`,
  historyAt: (sport) => `feed:${sport}:history_at`,
  nhl: "feed:nhl",
};

export function isFinished(g) {
  return g && g.status === "post";
}

export function splitFeed(feed, now = Date.now()) {
  const liveGames = [], historyGames = [];
  for (const g of feed.games ?? []) {
    const post = isFinished(g);
    const start = Date.parse(g.start_utc);
    if (!post || (Number.isFinite(start) && now - start < LIVE_RECENT_MS)) liveGames.push(g);
    if (post) historyGames.push(g);
  }
  const live = { ...feed, games: liveGames, part: "live" };
  const history = {
    generated_at: feed.generated_at,
    season: feed.season,
    sport: feed.sport,
    teams: feed.teams,
    players: feed.players,
    games: historyGames,
    part: "history",
  };
  return { live, history };
}

export function mergeFeedParts(live, history) {
  const byId = new Map();
  for (const g of history?.games ?? []) byId.set(String(g.game_id), g);
  for (const g of live?.games ?? []) byId.set(String(g.game_id), g); // live wins on overlap
  return {
    ...(history ?? {}),
    ...(live ?? {}),
    games: [...byId.values()],
    players: live?.players ?? history?.players,
    teams: live?.teams ?? history?.teams,
    season: live?.season ?? history?.season,
    generated_at: live?.generated_at ?? history?.generated_at,
    part: "full",
  };
}

export function partTtl(part) {
  return part === "history" ? HISTORY_TTL : FEED_TTL;
}

function cacheApi() {
  return typeof caches !== "undefined" ? caches.default : null;
}

function cacheKey(ctx, path) {
  return new Request(new URL(path, ctx.request.url).toString(), { method: "GET" });
}

async function readCache(cache, key) {
  if (!cache) return null;
  const hit = await cache.match(key);
  return hit ? hit.text() : null;
}

function writeCache(ctx, cache, key, body, ttl) {
  if (!cache) return;
  const put = cache.put(key, new Response(body, {
    headers: { "content-type": "application/json", "cache-control": `public, max-age=${ttl}` },
  }));
  if (ctx.waitUntil) ctx.waitUntil(put);
  else return put;
}

async function kvGet(kv, key) {
  if (!kv) return null;
  try { return await kv.get(key, { cacheTtl: KV_CACHE_TTL }); }
  catch (_) { return null; }
}

function looksLikeFeed(text) {
  if (!text || (text[0] !== "{" && text[0] !== "[")) return false;
  try { JSON.parse(text); return true; } catch (_) { return false; }
}

async function fetchUpstream(ctx, sport, part) {
  const base = ctx.env?.FEED_BASE || FEED_UPSTREAM;
  const q = new URLSearchParams({ sport });
  if (part && part !== "full") q.set("part", part);
  const up = await fetch(`${base}?${q}`, {
    headers: { accept: "application/json" },
    cf: { cacheTtl: partTtl(part), cacheEverything: true },
  });
  if (!up.ok) throw new Error(`feed ${sport} ${up.status}`);
  const body = await up.text();
  if (!looksLikeFeed(body)) throw new Error(`feed ${sport} invalid`);
  return body;
}

async function bodyFromKv(kv, sport, part) {
  if (part === "live" || part === "history") {
    const slice = await kvGet(kv, kvKey[part](sport));
    if (slice) return slice;
  }
  const full = await kvGet(kv, kvKey.full(sport));
  if (full) {
    if (part === "full") return full;
    const { live, history } = splitFeed(JSON.parse(full));
    return JSON.stringify(part === "history" ? history : live);
  }
  if (part === "full") {
    const [liveText, historyText] = await Promise.all([
      kvGet(kv, kvKey.live(sport)),
      kvGet(kv, kvKey.history(sport)),
    ]);
    if (liveText && historyText) return JSON.stringify(mergeFeedParts(JSON.parse(liveText), JSON.parse(historyText)));
    if (liveText) return liveText;
    if (historyText) return historyText;
  }
  return null;
}

async function bodyFromUpstream(ctx, sport, part) {
  // Interim path used only when FEED_KV is not bound. Still one fetch per data centre per TTL,
  // never one fetch per visitor. After KV is bound this function is not used.
  if (part === "full") return fetchUpstream(ctx, sport, "full");
  try {
    const sliced = await fetchUpstream(ctx, sport, part);
    const parsed = JSON.parse(sliced);
    // Live Supabase ignores unknown query params today and returns the full feed. Split locally
    // so /api/feed?part=live stays small even before the SQL/edge-function change is applied.
    const split = splitFeed(parsed);
    if (part === "live" && (parsed.games ?? []).some((g) => isFinished(g) && Date.now() - Date.parse(g.start_utc) >= LIVE_RECENT_MS)) {
      return JSON.stringify(split.live);
    }
    if (part === "history" && (parsed.games ?? []).some((g) => !isFinished(g))) {
      return JSON.stringify(split.history);
    }
    return sliced;
  } catch (_) {
    const full = JSON.parse(await fetchUpstream(ctx, sport, "full"));
    const split = splitFeed(full);
    return JSON.stringify(part === "history" ? split.history : split.live);
  }
}

/** Text of one NBA/NFL feed slice. part is "full" | "live" | "history". */
export async function cachedFeedText(ctx, sport, part = "full") {
  const ttl = partTtl(part);
  const cache = cacheApi();
  const freshKey = cacheKey(ctx, `/api/feed?sport=${sport}&part=${part}`);
  const staleKey = cacheKey(ctx, `/api/feed-last-good?sport=${sport}&part=${part}`);
  const fresh = await readCache(cache, freshKey);
  if (fresh) return fresh;

  try {
    let body = null;
    if (ctx.env?.FEED_KV) {
      body = await bodyFromKv(ctx.env.FEED_KV, sport, part);
      if (!body) throw new Error(`feed ${sport} kv empty`);
    } else {
      body = await bodyFromUpstream(ctx, sport, part);
    }
    writeCache(ctx, cache, freshKey, body, ttl);
    writeCache(ctx, cache, staleKey, body, HISTORY_TTL);
    return body;
  } catch (err) {
    const stale = await readCache(cache, staleKey);
    if (stale) return stale;
    throw err;
  }
}

export async function cachedNhlText(ctx) {
  const ttl = FEED_TTL;
  const cache = cacheApi();
  const freshKey = cacheKey(ctx, "/api/nhl-picks-feed");
  const staleKey = cacheKey(ctx, "/api/nhl-picks-feed-last-good");
  const fresh = await readCache(cache, freshKey);
  if (fresh) return fresh;
  try {
    let body = null;
    if (ctx.env?.FEED_KV) {
      body = await kvGet(ctx.env.FEED_KV, kvKey.nhl);
      if (!body) throw new Error("nhl kv empty");
    } else {
      const up = await fetch(ctx.env?.NHL_FEED_BASE || NHL_UPSTREAM, {
        headers: { accept: "application/json" },
        cf: { cacheTtl: ttl, cacheEverything: true },
      });
      if (!up.ok) throw new Error(`nhl feed ${up.status}`);
      body = await up.text();
      if (!looksLikeFeed(body)) throw new Error("nhl feed invalid");
    }
    writeCache(ctx, cache, freshKey, body, ttl);
    writeCache(ctx, cache, staleKey, body, HISTORY_TTL);
    return body;
  } catch (err) {
    const stale = await readCache(cache, staleKey);
    if (stale) return stale;
    throw err;
  }
}

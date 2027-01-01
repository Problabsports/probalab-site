// Global feed cache: split/merge stay lossless, KV hits never call Supabase, and a miss storm
// serves last-good instead of fetching upstream once per request.
import assert from "node:assert/strict";
import { splitFeed, mergeFeedParts, cachedFeedText, cachedNhlText, kvKey } from "../functions/_shared/feed-cache.js";
import { onRequestGet as feedGet } from "../functions/api/feed.js";
import { refreshAll } from "../workers/feed-refresh/refresh.js";

const now = Date.parse("2027-01-02T00:00:00Z");
const feed = {
  generated_at: "2027-01-02T00:00:00Z",
  season: 2027,
  sport: "NBA",
  players: [["BOS", "A", 10, 1, 1, 1, 0, 0]],
  games: [
    { game_id: "1", status: "post", start_utc: "2026-11-01T00:00:00Z", home: "BOS", away: "NY", home_score: 110, away_score: 100, pick: "BOS", won: true },
    { game_id: "2", status: "post", start_utc: "2027-01-01T12:00:00Z", home: "MIA", away: "ORL", home_score: 99, away_score: 90, pick: "MIA", won: true },
    { game_id: "3", status: "pre", start_utc: "2027-01-03T00:00:00Z", home: "LAL", away: "GS", pick: "LAL", pick_p: 0.61, light: "ORANGE" },
  ],
};

{
  const { live, history } = splitFeed(feed, now);
  assert.deepEqual(history.games.map((g) => g.game_id), ["1", "2"]);
  assert.deepEqual(live.games.map((g) => g.game_id).sort(), ["2", "3"], "live keeps upcoming and games finished in the last 48h");
  const merged = mergeFeedParts(live, history);
  assert.equal(merged.games.length, 3);
  assert.equal(merged.players.length, 1);
  const ids = merged.games.map((g) => g.game_id).sort();
  assert.deepEqual(ids, ["1", "2", "3"]);
}

function memoryKv(seed = {}) {
  const store = new Map(Object.entries(seed));
  return {
    store,
    async get(key) { return store.has(key) ? store.get(key) : null; },
    async put(key, value) { store.set(key, String(value)); },
  };
}

function memoryCache() {
  const store = new Map();
  return {
    store,
    async match(req) { const r = store.get(req.url); return r ? r.clone() : undefined; },
    async put(req, res) { store.set(req.url, res.clone()); },
  };
}

const cache = memoryCache();
globalThis.caches = { default: cache };

const ctx = (env = {}) => {
  const pending = [];
  return {
    request: new Request("https://probalabsports.com/api/feed?sport=nba"),
    env,
    waitUntil: (p) => pending.push(p),
    done: () => Promise.all(pending),
  };
};

let fetches = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  fetches++;
  const u = String(url);
  if (u.includes("nhl-picks-feed")) return new Response(JSON.stringify([{ id: "1", status: "pre" }]), { headers: { "content-type": "application/json" } });
  if (u.includes("sport=nfl")) return new Response(JSON.stringify({ season: 2026, games: [] }), { headers: { "content-type": "application/json" } });
  return new Response(JSON.stringify(feed), { headers: { "content-type": "application/json" } });
};

try {
  // KV path: two data-centre misses still never call Supabase.
  const kv = memoryKv({ [kvKey.full("nba")]: JSON.stringify(feed) });
  cache.store.clear();
  fetches = 0;
  const a = ctx({ FEED_KV: kv });
  const text1 = await cachedFeedText(a, "nba", "full");
  await a.done();
  cache.store.clear(); // simulate a different data centre with an empty Cache API
  const b = ctx({ FEED_KV: kv });
  const text2 = await cachedFeedText(b, "nba", "full");
  await b.done();
  assert.equal(JSON.parse(text1).games.length, 3);
  assert.equal(text1, text2);
  assert.equal(fetches, 0, "KV hits must not call Supabase");

  const liveText = await cachedFeedText(ctx({ FEED_KV: kv }), "nba", "live");
  const live = JSON.parse(liveText);
  assert.ok(live.games.every((g) => g.status !== "post" || Date.now() - Date.parse(g.start_utc) < 48 * 3600e3));
  assert.ok(!live.games.some((g) => g.game_id === "1"), "old finished games stay off the live slice");

  const history = JSON.parse(await cachedFeedText(ctx({ FEED_KV: kv }), "nba", "history"));
  assert.ok(history.games.every((g) => g.status === "post"));
  assert.equal(mergeFeedParts(live, history).games.length, 3);

  // Empty KV: last-good from this data centre, still no Supabase.
  cache.store.clear();
  const warm = ctx({ FEED_KV: kv });
  await cachedFeedText(warm, "nba", "full");
  await warm.done();
  kv.store.clear();
  // expire the fresh copy only
  for (const url of [...cache.store.keys()]) if (!url.includes("feed-last-good")) cache.store.delete(url);
  fetches = 0;
  const stale = await cachedFeedText(ctx({ FEED_KV: kv }), "nba", "full");
  assert.equal(JSON.parse(stale).games.length, 3);
  assert.equal(fetches, 0, "empty KV serves last-good and does not stampede Supabase");

  // Empty KV and no last-good: fail closed.
  cache.store.clear();
  await assert.rejects(() => cachedFeedText(ctx({ FEED_KV: kv }), "nba", "full"));
  assert.equal(fetches, 0);

  // Unbound KV (tests / before owner setup): FEED_BASE is used, then cached.
  cache.store.clear();
  fetches = 0;
  const local = ctx({ FEED_BASE: "https://feed.test/feed" });
  const first = await cachedFeedText(local, "nba", "full");
  await local.done();
  const second = await cachedFeedText(ctx({ FEED_BASE: "https://feed.test/feed" }), "nba", "full");
  assert.equal(JSON.parse(first).season, 2027);
  assert.equal(first, second);
  assert.equal(fetches, 1, "without KV, one upstream read fills the colo cache");

  const partRes = await feedGet({
    request: new Request("https://probalabsports.com/api/feed?sport=nba&part=history"),
    env: { FEED_BASE: "https://feed.test/feed" },
    waitUntil: () => {},
  });
  assert.equal(partRes.status, 200);
  const partBody = await partRes.json();
  assert.ok(partBody.games.every((g) => g.status === "post"));

  // NHL KV path
  cache.store.clear();
  fetches = 0;
  const nhlKv = memoryKv({ [kvKey.nhl]: JSON.stringify([{ id: "9", status: "pre" }]) });
  const nhl = await cachedNhlText(ctx({ FEED_KV: nhlKv }));
  assert.equal(JSON.parse(nhl)[0].id, "9");
  assert.equal(fetches, 0);

  // Worker refresh writes full copies and skips a rewrite when the body is unchanged.
  const workerKv = memoryKv();
  fetches = 0;
  const env = { FEED_KV: workerKv, FEED_BASE: "https://feed.test/feed", NHL_FEED_BASE: "https://feed.test/nhl-picks-feed", FEED_SPLIT: "0" };
  const r1 = await refreshAll(env, now);
  assert.equal(r1.ok, true);
  assert.ok(workerKv.store.get(kvKey.full("nba")));
  assert.ok(workerKv.store.get(kvKey.nhl));
  const writesAfterFirst = workerKv.store.size;
  const before = fetches;
  const r2 = await refreshAll(env, now);
  assert.equal(r2.ok, true);
  assert.equal(workerKv.store.size, writesAfterFirst);
  assert.ok(fetches > before, "refresh still reads origin");
} finally {
  globalThis.fetch = realFetch;
  delete globalThis.caches;
}

console.log("feed-cache.test.mjs ok");

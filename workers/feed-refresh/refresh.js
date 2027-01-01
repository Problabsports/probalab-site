// Cron Worker helpers: fetch each feed as text and write KV. No JSON.parse of the full season
// feed — Workers Free allows 10 ms CPU per cron invocation, and parsing ~529 KB JSON plus a
// split would blow that budget. Pages Functions split on read when only the full copy exists.

export const FEED_UPSTREAM = "https://zwdpsereqicvzbtfrrnd.supabase.co/functions/v1/probalab-feed";
export const NHL_UPSTREAM = "https://zwdpsereqicvzbtfrrnd.supabase.co/functions/v1/nhl-picks-feed";
export const HISTORY_MAX_AGE_MS = 6 * 3600e3;

export const kvKey = {
  full: (sport) => `feed:${sport}:full`,
  live: (sport) => `feed:${sport}:live`,
  history: (sport) => `feed:${sport}:history`,
  historyAt: (sport) => `feed:${sport}:history_at`,
  nhl: "feed:nhl",
};

export function looksLikeFeed(text) {
  return typeof text === "string" && (text[0] === "{" || text[0] === "[") && text.length > 2;
}

export async function putIfChanged(kv, key, body) {
  const prev = await kv.get(key);
  if (prev === body) return false;
  await kv.put(key, body);
  return true;
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`${url} ${res.status}`);
  const text = await res.text();
  if (!looksLikeFeed(text)) throw new Error(`${url} invalid`);
  return text;
}

async function refreshFullSport(env, sport) {
  const base = env.FEED_BASE || FEED_UPSTREAM;
  const body = await fetchText(`${base}?sport=${sport}`);
  await putIfChanged(env.FEED_KV, kvKey.full(sport), body);
}

async function refreshSplitSport(env, sport, now) {
  const base = env.FEED_BASE || FEED_UPSTREAM;
  const live = await fetchText(`${base}?sport=${sport}&part=live`);
  await putIfChanged(env.FEED_KV, kvKey.live(sport), live);
  const stamped = Number(await env.FEED_KV.get(kvKey.historyAt(sport))) || 0;
  if (now - stamped < HISTORY_MAX_AGE_MS) return;
  const history = await fetchText(`${base}?sport=${sport}&part=history`);
  await putIfChanged(env.FEED_KV, kvKey.history(sport), history);
  await env.FEED_KV.put(kvKey.historyAt(sport), String(now));
}

async function refreshNhl(env) {
  const body = await fetchText(env.NHL_FEED_BASE || NHL_UPSTREAM);
  await putIfChanged(env.FEED_KV, kvKey.nhl, body);
}

/** Refresh every feed. A failure leaves the previous KV value in place. */
export async function refreshAll(env, now = Date.now()) {
  if (!env?.FEED_KV) throw new Error("FEED_KV binding missing");
  const split = env.FEED_SPLIT === "1" || env.FEED_SPLIT === "true";
  const errors = [];
  for (const sport of ["nba", "nfl"]) {
    try {
      if (split) await refreshSplitSport(env, sport, now);
      else await refreshFullSport(env, sport);
    } catch (e) { errors.push(`${sport}: ${e.message || e}`); }
  }
  try { await refreshNhl(env); }
  catch (e) { errors.push(`nhl: ${e.message || e}`); }
  return { ok: errors.length === 0, errors, split };
}

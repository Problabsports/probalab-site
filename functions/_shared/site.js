import { getInjuries, gameInjuriesHtml, INJ_CSS } from "./injuries.js";
import { WRITTEN } from "./written.js";
// Shared server-side rendering for ProbaLab's crawlable pages (game previews, sport hubs, sitemap).
// Data comes from the same public feed as the app (/api/feed), through the same edge cache key.
// Rules: no bookmaker names or prices; no third-party written text (injury statuses are our own labels).

import { venueOf } from "./venues.js";
import {
  parseGameFilters, matchesLightFilter, sortGreenFirst,
  renderFilterBar, renderControlBar, emptyFilterMessage, todayCachePlan,
} from "./game-filters.js";
import { injuryBadge, applyInjuryPreviewDemo, injuryOf, injuryPillsHtml } from "./injury-warning.js";
import { phoneAttrs, weekLabel } from "./phone-row.js";
import { labelLong, scaleText, shownLight, bestValueTag, isTip as isTipLight, chanceText } from "./lights.js";
import { enrichGamesWithInjuries } from "./injury-enrich.js";
import { discordJoin, discordNavLink, socialFooterStack, discordCta } from "./discord.js";
import { marketIndex, cardFromFeedGame, sportBoard, sportPageHref, lightsDisclosure, groupLabel } from "./matchup-card.js";
export const ORIGIN = "https://probalabsports.com";
const FEED = "https://zwdpsereqicvzbtfrrnd.supabase.co/functions/v1/probalab-feed";
const TTL = 180; // EGRESS-20261202: was 90. Seconds a data centre reuses one copy of each feed.

export const NBA_TEAMS = { ATL: "Atlanta Hawks", BOS: "Boston Celtics", BKN: "Brooklyn Nets", CHA: "Charlotte Hornets", CHI: "Chicago Bulls", CLE: "Cleveland Cavaliers", DAL: "Dallas Mavericks", DEN: "Denver Nuggets", DET: "Detroit Pistons", GS: "Golden State Warriors", HOU: "Houston Rockets", IND: "Indiana Pacers", LAC: "LA Clippers", LAL: "Los Angeles Lakers", MEM: "Memphis Grizzlies", MIA: "Miami Heat", MIL: "Milwaukee Bucks", MIN: "Minnesota Timberwolves", NO: "New Orleans Pelicans", NY: "New York Knicks", OKC: "Oklahoma City Thunder", ORL: "Orlando Magic", PHI: "Philadelphia 76ers", PHX: "Phoenix Suns", POR: "Portland Trail Blazers", SAC: "Sacramento Kings", SA: "San Antonio Spurs", TOR: "Toronto Raptors", UTAH: "Utah Jazz", WSH: "Washington Wizards" };

// ------------------------------------------------------------------ data
// The one place that talks to Supabase probalab-feed. /api/feed and every server-rendered page go
// through here, sharing one edge cache entry per sport (key /api/feed?sport=…, TTL 180s).
// EGRESS-20261202: the upstream fetch also carries cf.cacheTtl so a miss here can be served by Cloudflare's own
// (tiered) cache before reaching Supabase. caches.default alone is per data centre and never tiered.
export const FEED_SPORTS = new Set(["nba", "nfl"]);
export async function cachedFeedText(ctx, sport) {
  const cache = caches.default;
  const key = new Request(new URL(`/api/feed?sport=${sport}`, ctx.request.url).toString(), { method: "GET" });
  const hit = await cache.match(key);
  if (hit) return hit.text();
  const base = ctx.env?.FEED_BASE || FEED;
  const up = await fetch(`${base}?sport=${sport}`, { headers: { accept: "application/json" }, cf: { cacheTtl: TTL, cacheEverything: true } });
  if (!up.ok) throw new Error(`feed ${sport} ${up.status}`);
  const body = await up.text();
  ctx.waitUntil(cache.put(key, new Response(body, { headers: { "content-type": "application/json", "cache-control": `public, max-age=${TTL}` } })));
  return body;
}

export async function getFeed(ctx, sport) {
  const feed = JSON.parse(await cachedFeedText(ctx, sport));
  try { feed.__hostname = new URL(ctx.request.url).hostname; } catch (_) {}
  // Attach injury_warning/note for sports the feed does not yet ship (NFL now; NBA keeps feed fields).
  try {
    if (Array.isArray(feed.games)) {
      const names = sport === "nfl"
        ? Object.fromEntries((feed.teams ?? []).map(([a, n]) => [a, n]))
        : null;
      if (names) {
        for (const g of feed.games) {
          g.home_name = g.home_name || names[g.home] || g.home;
          g.away_name = g.away_name || names[g.away] || g.away;
        }
      }
      await enrichGamesWithInjuries(ctx, sport, feed.games);
    }
  } catch (_) {}
  return feed;
}

// normalised game list for one sport
export function gamesOf(sport, feed) {
  const names = sport === "nfl" ? Object.fromEntries((feed.teams ?? []).map(([a, n]) => [a, n])) : NBA_TEAMS;
  const nm = (c) => names[c] ?? c;
  const games = (feed.games ?? []).filter((g) => g.season === feed.season).map((g) => ({
    ...g, sport, home_name: nm(g.home), away_name: nm(g.away), pick_name: g.pick ? nm(g.pick) : null,
    pick_p: g.pick_p == null ? null : Number(g.pick_p), clv: g.clv == null ? null : Number(g.clv),
    fair_price: undefined, value_price: undefined, // never shown: no odds or prices on the site
  }));
  if (sport === "nba") applyInjuryPreviewDemo(games, feed.__hostname);
  // Light guard (lights.json): green first. A Best value pick in the green range shows GREEN and keeps a Best value
  // tag (g.best_value), counted once in the green record; the Best value light is only for Best value picks below
  // the green range. In a guarded sport (NBA) a feed GREEN under the green cut-off keeps its cut-off light.
  for (const g of games) {
    const feedFlag = g.best_value === true; // newer feed: light GREEN + best_value true for a 65%+ Best value pick
    g.best_value = false;
    if (g.pick_p == null || !g.light) continue;
    g.best_value = bestValueTag(sport, g.light, g.pick_p, feedFlag);
    g.light = shownLight(sport, g.light, g.pick_p);
  }
  games.forEach((g) => (g.path = gamePath(g)));
  return { games, names, season: feed.season, teams: feed.teams ?? [] };
}

// season records from finished games (NFL: regular season only)
export function records(games) {
  const r = {};
  const add = (t, res) => { r[t] ??= { w: 0, l: 0, t: 0 }; r[t][res]++; };
  for (const g of games) {
    if (g.status !== "post" || g.home_score == null) continue;
    if (g.sport === "nfl" && (g.game_type ?? "REG") !== "REG") continue;
    if (g.home_score === g.away_score) { add(g.home, "t"); add(g.away, "t"); }
    else if (g.home_score > g.away_score) { add(g.home, "w"); add(g.away, "l"); }
    else { add(g.away, "w"); add(g.home, "l"); }
  }
  return r;
}
const recStr = (x) => (x ? `${x.w}–${x.l}${x.t ? `–${x.t}` : ""}` : "0–0");

// ------------------------------------------------------------------ urls
export const slug = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// Intl.DateTimeFormat objects are expensive to build (~0.1ms each); building one per game per request
// pushed /nfl over the Workers CPU limit (error 1102). Build each formatter once and reuse it.
const ET_FMT = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
const etDate = (iso) => ET_FMT.format(new Date(iso));
export const gamePath = (g) => `/${g.sport}/${slug(g.away_name)}-vs-${slug(g.home_name)}-prediction-${etDate(g.start_utc)}-${g.game_id}`;
export const idFromSlug = (s) => (String(s).match(/-(\d+)$/) ?? [])[1] ?? null;

// ------------------------------------------------------------------ formatting
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const pct = (p) => (p == null || !Number.isFinite(Number(p)) ? "—" : `${Math.round(Number(p) * 100)}%`);
const sgn = (x, d = 1) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toFixed(d)}`;
const FMTS = new Map();
const fmt = (iso, tz, opts) => {
  const k = tz + "|" + JSON.stringify(opts ?? {});
  let f = FMTS.get(k);
  if (!f) { f = new Intl.DateTimeFormat("en-AU", { timeZone: tz, ...opts }); FMTS.set(k, f); }
  return f.format(new Date(iso));
};
const dayET = (iso) => fmt(iso, "America/New_York", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const timeET = (iso) => fmt(iso, "America/New_York", { hour: "numeric", minute: "2-digit", hour12: true }).replace(" ", "").toLowerCase();
const whenAU = (iso) => fmt(iso, "Australia/Melbourne", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZoneName: "short" });
export const shortDay = (iso) => fmt(iso, "America/New_York", { weekday: "short", day: "numeric", month: "short" });
// Light names and preview wording; cut-offs from lights.json.
function lightInfo(sport, l) {
  const s = scaleText(sport) || scaleText("nba");
  const words = {
    SUPER: "a value pick (NBA; bookie price beats our fair price)", GREEN: `a ${s.GREEN} top pick`,
    ORANGE: `a lean (${s.ORANGE})`, RED: `close to a coin flip (${s.RED})`,
  };
  return words[l] ? [labelLong(l), words[l]] : ["", ""];
}
const isTip = (g) => isTipLight(g.light);
const poss = (t) => `${esc(t)}${/s$/i.test(t) ? "'" : "'s"}`;
const list = (xs) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
const wkLabel = weekLabel;

// ------------------------------------------------------------------ written previews (built from our numbers)
function nbaPreview(g, rec) {
  const d = g.detail ?? {}, A = g.away_name, H = g.home_name, P = g.pick_name, pickHome = g.pick === g.home;
  const O = pickHome ? A : H, out = [];
  const lt = lightInfo("nba", g.light);
  out.push(`<p>${esc(P)} are our pick ${pickHome ? `at home against the ${esc(O)}` : `on the road against the ${esc(O)}`}. The model gives them a <b>${chanceText(g.pick_p)}</b> chance of winning, which makes this game ${esc(lt[1])}.</p>`);
  const ta = d.tal_away == null ? null : Number(d.tal_away), th = d.tal_home == null ? null : Number(d.tal_home);
  if (ta != null && th != null) {
    const tp = pickHome ? th : ta, to = pickHome ? ta : th;
    out.push(Math.abs(tp - to) < 0.75
      ? `<p>On the rosters we expect, the teams rate almost level (${tp.toFixed(1)} to ${to.toFixed(1)} on our team-strength rating), so ${pickHome ? "home court" : "rest and form"} decide${pickHome ? "s" : ""} the pick.</p>`
      : tp >= to
      ? `<p>On the rosters we expect, ${esc(P)} rate as the stronger team (${tp.toFixed(1)} to ${to.toFixed(1)} on our team-strength rating), and that is the main reason for the pick.</p>`
      : `<p>${esc(O)} rate slightly stronger on the rosters we expect (${to.toFixed(1)} to ${tp.toFixed(1)} on our team-strength rating), but ${pickHome ? "home court" : "rest and form"} push the pick to ${esc(P)}.</p>`);
  }
  const fa = d.form_away == null ? null : Number(d.form_away), fh = d.form_home == null ? null : Number(d.form_home);
  if (fa != null && fh != null && (fa !== 0 || fh !== 0)) {
    const f = (t, v) => `${esc(t)} have been ${v >= 0 ? "winning" : "losing"} by ${Math.abs(v).toFixed(1)} points a game`;
    const played = (t) => { const x = rec[t]; return x ? x.w + x.l : 0; };
    out.push(`<p>${played(g.away) + played(g.home) === 0 ? "Form at the end of last season" : "Recent form"}: ${f(A, fa)}, while ${f(H, fh)}.</p>`);
  }
  const ra = Number(d.rest_away ?? 0), rh = Number(d.rest_home ?? 0), restBits = [];
  if (ra === 1) restBits.push(`${esc(A)} are on the second night of a back-to-back`);
  if (rh === 1) restBits.push(`${esc(H)} are on the second night of a back-to-back`);
  if (!restBits.length && ra && rh && Math.abs(ra - rh) >= 2) restBits.push(`${esc(ra > rh ? A : H)} have had ${Math.max(ra, rh)} days' rest to ${Math.min(ra, rh)} for ${esc(ra > rh ? H : A)}`);
  if (restBits.length) out.push(`<p>Schedule: ${list(restBits)}, which the model takes into account.</p>`);
  const inj = (team, arr) => {
    const xs = (arr ?? []).filter((m) => Number(m.min ?? 0) >= 15).sort((a, b) => b.min - a.min);
    const outP = xs.filter((m) => m.status === "Out").map((m) => `${esc(m.player)} (${Math.round(m.min)} min a game)`);
    const unsure = xs.filter((m) => m.status === "Questionable" || m.status === "Doubtful").map((m) => `${esc(m.player)} (${m.status.toLowerCase()})`);
    const bits = [];
    if (outP.length) bits.push(`${esc(team)} will be without ${list(outP)}`);
    if (unsure.length) bits.push(`${list(unsure)} may not play for ${esc(team)}`);
    return bits;
  };
  const injBits = [...inj(A, d.missing_away), ...inj(H, d.missing_home)];
  out.push(injBits.length ? `<p>Injuries: ${list(injBits)}. Players listed as unsure are counted by how likely they are to play.</p>`
    : `<p>Injuries: neither team has a regular player on the injury report at the time of writing.</p>`);
  const rA = rec[g.away], rH = rec[g.home];
  if ((rA && rA.w + rA.l) || (rH && rH.w + rH.l)) out.push(`<p>Season so far: ${esc(A)} are ${recStr(rA)} and ${esc(H)} are ${recStr(rH)}.</p>`);
  return out;
}

function nflPreview(g, rec) {
  const d = g.detail ?? {}, A = g.away_name, H = g.home_name, P = g.pick_name, pickHome = g.pick === g.home;
  const O = pickHome ? A : H, out = [], lt = lightInfo("nfl", g.light);
  out.push(`<p>${esc(P)} are our pick ${g.neutral ? `against the ${esc(O)} at a neutral venue` : pickHome ? `at home against the ${esc(O)}` : `on the road against the ${esc(O)}`} in ${wkLabel(g.week)}. The model gives them a <b>${chanceText(g.pick_p)}</b> chance of winning, which makes this game ${esc(lt[1])}.</p>`);
  const ea = Number(d.elo_away), eh = Number(d.elo_home);
  if (Number.isFinite(ea) && Number.isFinite(eh)) {
    const ep = pickHome ? eh : ea, eo = pickHome ? ea : eh;
    out.push(Math.abs(ep - eo) < 15
      ? `<p>The two teams have almost the same rating (${Math.round(ep)} to ${Math.round(eo)}), so ${pickHome && !g.neutral ? "home field" : "the quarterback situation and rest"} decide${pickHome && !g.neutral ? "s" : ""} the pick.</p>`
      : ep >= eo
      ? `<p>${esc(P)} have the higher team rating (${Math.round(ep)} to ${Math.round(eo)}), built from results and winning margins${g.neutral ? "" : pickHome ? ", and they also have home field" : ""}.</p>`
      : `<p>${esc(O)} have the higher team rating (${Math.round(eo)} to ${Math.round(ep)}), but ${pickHome && !g.neutral ? "home field" : "the quarterback situation and rest"} push the pick to ${esc(P)}.</p>`);
  }
  const ra = Number(d.rest_away ?? 7), rh = Number(d.rest_home ?? 7), restBits = [];
  if (ra >= 13) restBits.push(`${esc(A)} are coming off a bye`);
  if (rh >= 13) restBits.push(`${esc(H)} are coming off a bye`);
  if (ra <= 5 && rh > 5) restBits.push(`${esc(A)} are on a short week`);
  if (rh <= 5 && ra > 5) restBits.push(`${esc(H)} are on a short week`);
  if (restBits.length) out.push(`<p>Schedule: ${list(restBits)}.</p>`);
  const qb = (team, q, flag) => {
    if (!q?.name) return `${esc(team)} have no recent starting quarterback on record`;
    const st = String(q.status ?? "");
    if (/out|doubtful|injured reserve|suspend/i.test(st)) return `${poss(team)} starter ${esc(q.name)} is listed ${esc(st.toLowerCase())}, so we have assumed a backup starts`;
    if (/questionable/i.test(st)) return `${poss(team)} ${esc(q.name)} is listed questionable, so we have counted part of the backup effect`;
    if (flag) return `we expect ${esc(q.name)} to start for ${esc(team)}, ${q.starts < 8 ? `with only ${q.starts} career start${q.starts === 1 ? "" : "s"}` : "though he hasn't been their regular starter this season"}`;
    return `we expect ${esc(q.name)} to start for ${esc(team)} (${q.starts} career starts)`;
  };
  out.push(`<p>Quarterbacks: ${qb(A, d.qb_away, d.qb_flag_away)}; ${qb(H, d.qb_home, d.qb_flag_home)}. We assume each team's most recent starter plays unless the injury report says otherwise.</p>`);
  const rA = rec[g.away], rH = rec[g.home];
  if ((rA && rA.w + rA.l + rA.t) || (rH && rH.w + rH.l + rH.t)) out.push(`<p>Season so far: ${esc(A)} are ${recStr(rA)} and ${esc(H)} are ${recStr(rH)}.</p>`);
  return out;
}

// Email newsletter sign-up retired: every sign-up spot is now a "Join our Discord" block.
// Only the home page callout and the free-board unlock card post to /api/subscribe (Supabase newsletter_signups).
// signupMain / signupForm keep their names so existing callers swap over without changes.
export const signupMain = (source) => discordJoin(source);
export const signupForm = (source) => discordJoin(source, { id: "newsletter" });
export const AMAZON_DISCLOSURE = `As an Amazon Associate I earn from qualifying purchases. Some links on ProbaLab are Amazon links marked "(paid link)". If you buy through one, we may earn a small commission at no extra cost to you. It never changes our predictions or which games we cover.`;

// ------------------------------------------------------------------ page shell
// Same labels and destinations on every page (index.html and the legal pages copy this markup).
// Desktop: short primary tab row + Sports and More dropdowns. Below 880px: logo + Today + drawer (Esc closes).
export const NAV_LINKS = [
  ["/today", "Today"],
  ["/results", "Results"],
  ["/members", "Members"],
];

// Core sports only (29 Nov 2026). Player props are paused: /props* redirects home (functions/props/_middleware.js).
// EPL, Championship and tennis are hidden: /epl*, /premier-league*, /championship* and /tennis* redirect home, and
// /<sport>/results still reaches the historical record (29 Nov 2026).
export const NAV_SPORTS = [
  ["/nba", "NBA"],
  ["/nfl", "NFL"],
  ["/nhl", "NHL"],
];

// Overflow tabs, kept in the More dropdown (and the drawer on phones).
export const NAV_MORE = [
  ["/teams", "Teams"],
  ["/injuries", "Injuries"],
  ["/accuracy", "Accuracy"],
  ["/lights", "Lights"],
  ["/how-it-works", "How it works"],
  ["/about", "About"],
];

function navLinkOn(path, href) {
  return path === href || (href.length > 1 && (path === href || path.startsWith(href + "/")));
}

function navDropdown(id, label, items, path, extra = "") {
  const on = items.some(([href]) => navLinkOn(path, href));
  const links = items.map(([href, text, cls]) => {
    const cur = navLinkOn(path, href);
    return `<a href="${href}" role="menuitem"${cls ? ` class="${cls}"` : ""}${cur ? ' aria-current="page"' : ""}>${text}</a>`;
  }).join("");
  return `<div class="nav-dd" data-nav-dd>
    <button type="button" class="nav-dd-btn" aria-expanded="false" aria-controls="${id}" aria-haspopup="menu"${on ? ' data-active="true"' : ""}>${label}</button>
    <div id="${id}" class="nav-dd-panel" role="menu" hidden>${links}${extra}</div>
  </div>`;
}

// One header for every page (Phase 2). index.html carries renderHeader("/", { staticHome: true }) verbatim
// (tests/header-sync.test.mjs): the home page fills #topPick and #discordNavSlot on the client.
export function renderHeader(path = "/", { staticHome = false } = {}) {
  const links = NAV_LINKS.map(([href, label]) => {
    const on = navLinkOn(path, href);
    return `<a href="${href}"${on ? ' aria-current="page"' : ""}>${label}</a>`;
  });
  links.push(navDropdown("nav-sports-menu", "Sports", NAV_SPORTS, path));
  links.push(navDropdown("nav-more-menu", "More", NAV_MORE, path));
  const discord = staticHome ? '<span id="discordNavSlot"></span>' : discordNavLink();
  if (discord) links.push(discord);
  const slot = staticHome ? '<span class="toppick-slot"><a class="toppick" id="topPick" hidden></a></span>' : "";
  return `<header class="site top site-head" data-site-head><div class="wrap">
  <div class="brandwrap"><a class="brand" href="/"${staticHome ? " data-home" : ""}>Proba<b>Lab</b></a>${slot}</div>
  <a class="nav-today" href="/today">Today</a>
  <button type="button" class="nav-toggle" aria-expanded="false" aria-controls="site-menu" aria-label="Open menu">Menu</button>
  <nav id="site-menu" class="site-nav" aria-label="Main">${links.join("")}</nav>
</div></header>`;
}

export const asHead = async (get, ctx) => {
  const r = await get(ctx);
  return new Response(null, { status: r.status, headers: r.headers });
};

// ogImage: the share card for this page (1200x630, at the site root). Bump the file name when the art changes:
// X and Discord cache cards by image URL, so overwriting a file in place never refreshes old cards.
export const OG_IMAGE = "/og-image-v2.png";
export function shell({ title, description, path, body, jsonld, noindex = false, ogType = "website", signup = true, ogImage = OG_IMAGE, afterScripts = "" }) {
  const url = ORIGIN + path;
  return `<!doctype html>
<html lang="en-AU">
<head>
<!-- Google Analytics 4 (G-SS0L9DMVG3), Consent Mode v2: loads only after Accept --><script src="/consent.js"></script>
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9777350158785226" crossorigin="anonymous"></script>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#07090e">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${noindex ? `<meta name="robots" content="noindex">` : `<link rel="canonical" href="${esc(url)}">`}
<meta property="og:site_name" content="ProbaLab">
<meta property="og:type" content="${ogType}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${ORIGIN}${esc(ogImage)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${ORIGIN}${esc(ogImage)}">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="icon" href="/favicon-32.png" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@600;700&family=IBM+Plex+Sans:wght@400;500;600&display=swap">
<link rel="stylesheet" href="/tokens.css">
<link rel="stylesheet" href="/page.css">
<link rel="stylesheet" href="/site-nav.css">
<link rel="stylesheet" href="/phone.css">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="ProbaLab">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
${jsonld ? `<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, "\\u003c")}</script>` : ""}
</head>
<body>
${renderHeader(path)}
<main class="wrap">
${body}
</main>
<footer><div class="wrap">
  ${signup ? signupForm(path === "/" ? "home" : path.split("/")[1] || "page") : ""}
  ${signup ? "" : socialFooterStack()}
  <p><b>Predictions for entertainment, not advice.</b></p>
  <p class="small"><b>18+ only. Gamble responsibly.</b> <a href="/responsible-gambling">Responsible gambling</a>. For free and confidential support call <a href="tel:1800858858">1800 858 858</a> or visit <a href="https://www.gamblinghelponline.org.au" rel="noopener" target="_blank">gamblinghelponline.org.au</a>.</p>
  <p class="small">${AMAZON_DISCLOSURE}</p>
  <p class="links"><a href="/about">About</a><a href="/how-it-works">How it works</a><a href="/backtest">Backtest</a><a href="/results">Results</a><a href="/lights">How the lights work</a><a href="/faq">FAQ</a><a href="/nba">NBA</a><a href="/nfl">NFL</a><a href="/nhl">NHL</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/refund">Refunds</a><a href="/contact">Contact</a><a href="/tools">Odds tools</a></p>
  <p>© ${new Date().getUTCFullYear()} ProbaLab · probalabsports.com · Not affiliated with the NBA, the NFL, the NHL or any team.</p>
</div></footer>
<script>
// show times in the reader's own time zone
document.querySelectorAll("time[data-local]").forEach(function (t) {
  try { t.textContent = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(t.getAttribute("datetime"))); } catch (e) {}
});
</script>${afterScripts}
<script src="/site-nav.js"></script>
<script src="/lights.js"></script>
<script src="/phone-core.js"></script>
<script src="/free-board.js"></script>
<script src="/phone.js"></script>
<script src="/odds.js"></script>
<script src="/injury-warning.js"></script>
<!-- Cloudflare Web Analytics --><script defer src='https://static.cloudflareinsights.com/beacon.min.js' data-cf-beacon='{"token": "57d222ff2aaf4fd39b6d82524fe356ca"}'></script><!-- End Cloudflare Web Analytics -->
</body>
</html>`;
}

export const html = (s, status = 200, maxAge = 120) => new Response(s, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": maxAge ? `public, max-age=0, s-maxage=${maxAge}, must-revalidate` : "no-cache" } });

// ------------------------------------------------------------------ game page
export const chip = (l) => (l ? `<span class="chip ${esc(l)}">${esc(labelLong(l))}</span>` : "");
/** Small purple "Best value" tag beside a green light: the pick is green AND the price beats our fair price.
 *  Not shown on the Best value light itself (its chip already says Best value). Counted as green only. */
export const bvTag = (g) => (g && g.best_value && g.light !== "SUPER"
  ? `<span class="bv-tag" title="Also Best value: the price beats our fair price. Counted in the green record.">Best value</span>` : "");
export const sportName = (s) => ({ nba: "NBA", nfl: "NFL", nhl: "NHL", epl: "Premier League", championship: "Championship", tennis: "Tennis" }[s] ?? String(s).toUpperCase());

// the pre-game preview section: one code path for the game page (/nba/<game>) and the app's game view (via /api/preview)
export function previewSection(g, all) {
  const rec = records(all), post = g.status === "post" && g.home_score != null;
  const paras = g.pick ? (g.sport === "nfl" ? nflPreview(g, rec) : nbaPreview(g, rec)) : [];
  return paras.length ? `<section class="panel prose"><h2>${post ? "Our pre-game preview" : "Preview"}</h2>${paras.join("\n")}
    <p>${post ? "This preview was written from the data we had before the game." : `What could change the pick: late ${g.sport === "nfl" ? "quarterback" : "injury"} news. We re-check every ${g.sport === "nfl" ? 30 : 15} minutes until ${g.sport === "nfl" ? "kick-off" : "game time"}, then the pick is frozen and stays on our public record, win or lose.`}</p>
    ${isTip(g) && !post ? `<p>This is one of our top picks: ${esc(g.pick_name)} at ${chanceText(g.pick_p)} to win.</p>` : ""}
  </section>` : "";
}
// post-game review from /data/<sport>-reviews.json (shown only when one exists for a finished game)
function reviewHtml(r) {
  const part = (h, t) => (t ? `<h3>${h}</h3><p>${esc(t)}</p>` : "");
  return `<section class="panel prose review" id="game-review"><h2>Game review</h2>
    ${part("What happened", r.happened)}${part("What the model got right", r.right)}${part("What didn't work", r.missed)}${part("Why", r.why)}
    <p class="small">Written after the game. Scores and stats are checked against two independent sources.</p></section>`;
}
export function renderGame(g, all, rec, review = null, inj = null) {
  const S = sportName(g.sport), A = g.away_name, H = g.home_name;
  const post = g.status === "post" && g.home_score != null;
  const title = `${A} vs ${H} Prediction, ${shortDay(g.start_utc)} | ${S} | ProbaLab`;
  const pAway = g.pick ? (g.pick === g.away ? g.pick_p : 1 - g.pick_p) : null;
  const description = g.pick
    ? `${A} vs ${H} prediction: ${g.pick_name} ${chanceText(g.pick_p)} to win. ${post ? `Final ${g.away_score}–${g.home_score}. ` : ""}Team strength, ${g.sport === "nfl" ? "quarterbacks" : "injuries"}, rest and form, from ProbaLab's model.`
    : `${A} vs ${H}, ${dayET(g.start_utc)}. ProbaLab's prediction is posted before the game.`;
  const resultHtml = post && g.pick ? `<section class="panel"><h2>Result</h2>
      <p>Final: ${esc(A)} <b>${g.away_score}</b> – <b>${g.home_score}</b> ${esc(H)}. Our pick, ${esc(g.pick_name)}, ${g.won === true ? `<b class="pos">won ✓</b>` : g.won === false ? `<b class="neg">lost ✕</b>` : "was a tie"}.</p>
      
      <p><a href="/#${g.sport}-record">See our full record →</a></p></section>` : "";
  const same = all.filter((x) => x.game_id !== g.game_id && x.pick && etDate(x.start_utc) === etDate(g.start_utc)).slice(0, 12);
  const pickCard = g.pick ? `<section class="panel pick">
      <div class="row"><span class="team ${g.pick === g.away ? "on" : ""}"><a class="team-link" href="/${g.sport}/team/${slug(A)}"><span class="ab">${esc(g.away)}</span>${esc(A)}</a><span class="pc">${chanceText(pAway)}</span></span>
        <span class="at">@</span>
        <span class="team r ${g.pick === g.home ? "on" : ""}"><a class="team-link" href="/${g.sport}/team/${slug(H)}"><span class="ab">${esc(g.home)}</span>${esc(H)}</a><span class="pc">${chanceText(1 - pAway)}</span></span></div>
      <div class="bar" role="img" aria-label="${esc(A)} ${chanceText(pAway)}, ${esc(H)} ${chanceText(1 - pAway)}"><i class="${g.pick === g.away ? "pk" : ""}" style="width:${(pAway * 100).toFixed(1)}%"></i><i class="${g.pick === g.home ? "pk" : ""}" style="width:${((1 - pAway) * 100).toFixed(1)}%"></i></div>
      <dl class="kv"><div><dt>Pick</dt><dd>${esc(g.pick_name)}</dd></div><div><dt>Chance</dt><dd>${chanceText(g.pick_p)}</dd></div><div><dt>Light</dt><dd>${chip(g.light)}${bvTag(g)}</dd></div><div><dt>Confidence</dt><dd>${esc(confLabel(g.light))}</dd></div></dl>
      ${post ? "" : injuryPillsHtml((injuryOf(g) || {}).note)}
      ${injuryBadge(g)}
    </section>` : `<section class="panel"><p>Our prediction for this game is posted ${g.sport === "nfl" ? "up to 8 days before kick-off" : "about 48 hours before game time"}. Check back soon.</p></section>`;
  const body = `<a class="back" href="/#${g.sport}-predictions">← Back to ${S} predictions</a>
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/${g.sport}">${S} predictions</a> › <span>${esc(A)} vs ${esc(H)}</span></nav>
  <p class="eyebrow">// ${S}${g.sport === "nfl" ? ` · ${wkLabel(g.week)}` : ""} · ${esc(dayET(g.start_utc))}</p>
  <h1>${esc(A)} vs ${esc(H)} prediction</h1>
  <p class="when">${g.sport === "nfl" ? "Kick-off" : "Start"} ${esc(timeET(g.start_utc))} ET · <time data-local datetime="${esc(g.start_utc)}">${esc(whenAU(g.start_utc))}</time></p>
  ${pickCard}
  <p class="cta"><a class="btn" href="/#game-${esc(g.game_id)}">Full breakdown: team stats, players &amp; form →</a>${g.sport === "nba" && !post ? ` <a class="btn btn-ghost" href="/props/nba">Player props →</a>` : ""}</p>
  ${!post ? gameInjuriesHtml(g.sport, inj, g, A, H) + INJ_CSS : ""}
  ${resultHtml}
  ${g.sport === "nba" ? trendsHtml(g, all) : ""}
  ${!post && WRITTEN[g.game_id] ? `<section class="panel prose"><h2>Game preview</h2>${WRITTEN[g.game_id].map((t) => `<p>${esc(t)}</p>`).join("\n")}</section>` : ""}
  ${previewSection(g, all)}
  ${discordCta("game")}
  ${post ? "" : signupMain("game")}
  ${post && review ? reviewHtml(review) : ""}
  ${same.length ? `<section class="panel"><h2>More ${S} predictions that day</h2><ul class="games">${same.map(gameRow).join("")}</ul></section>` : ""}
  <p class="note">Probabilities come from ProbaLab's own model. They are for entertainment, not advice. <a href="/how-it-works">How it works</a>.</p>`;
  const venue = venueOf(g);
  const league = g.sport === "nfl" ? { "@type": "SportsOrganization", name: "NFL", url: "https://www.nfl.com" }
    : { "@type": "SportsOrganization", name: "NBA", url: "https://www.nba.com" };
  const team = (n) => ({ "@type": "SportsTeam", name: n });
  // full event data lives only on the game page (hub pages link here through an ItemList)
  const jsonld = {
    "@context": "https://schema.org", "@type": "SportsEvent",
    name: `${A} vs ${H}`, sport: g.sport === "nfl" ? "American football" : "Basketball",
    startDate: g.start_utc, url: ORIGIN + g.path,
    // estimated end (typical game length): NBA ~2.5 h, NFL ~3.5 h
    endDate: new Date(new Date(g.start_utc).getTime() + (g.sport === "nfl" ? 3.5 : 2.5) * 3600e3).toISOString(),
    eventStatus: "https://schema.org/EventScheduled", eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    ...(venue ? { location: venue } : {}),
    image: [`${ORIGIN}${OG_IMAGE}`, `${ORIGIN}/icon-512.png`],
    description,
    organizer: league,
    homeTeam: team(H), awayTeam: team(A),
    competitor: [team(A), team(H)], performer: [team(A), team(H)],
  };
  return shell({ title, description, path: g.path, body, jsonld, noindex: !g.pick, ogType: "article", signup: post }); // pre-game body has signupMain; finished games keep footer only
}

export function gameRow(g) {
  const post = g.status === "post" && g.home_score != null;
  const warn = injuryBadge(g);
  return `<li class="${warn ? "has-injury-watch" : ""}"${phoneAttrs(g, g.sport)}><a href="${esc(g.path)}"><span class="d">${esc(shortDay(g.start_utc))}</span><span class="m">${esc(g.away_name)} @ ${esc(g.home_name)}</span>
    <span class="p">${g.pick ? `${esc(g.pick)} ${chanceText(g.pick_p)}` : "soon"}</span><span class="chip-with-warn">${chip(g.light)}${bvTag(g)}</span>${post && g.pick ? `<span class="r ${g.won ? "pos" : "neg"}">${g.won ? "✓" : "✕"} ${g.away_score}–${g.home_score}</span>` : ""}${warn}</a></li>`;
}

// ------------------------------------------------------------------ sport hub
// Phase 2.1: direct-to-board. Title + one count line, the control bar (All · NBA · NFL · NHL, light filter, How lights
// work), then matchup cards grouped by Sydney day (NFL: week), then Recent results as compact settled cards. The
// long-form copy that explains the model moves below the board. Default view is All lights (every game, green first).
export function renderHub(sport, data, { reqUrl = null, market = null } = {}) {
  const S = sportName(sport), now = Date.now();
  const filters = parseGameFilters(reqUrl || `${ORIGIN}/${sport}`, { defaultLight: "all" });
  const allUp = data.games.filter((g) => g.pick && g.status !== "post" && new Date(g.start_utc).getTime() > now - 4 * 3600e3).sort((a, b) => a.start_utc.localeCompare(b.start_utc));
  let upcoming = allUp.filter((g) => matchesLightFilter(g, filters.light));
  if (filters.light === "all") upcoming = sortGreenFirstByGroup(upcoming, sport);
  const recent = data.games.filter((g) => g.pick && g.status === "post" && g.won != null).sort((a, b) => b.start_utc.localeCompare(a.start_utc)).slice(0, 12);
  const settled = data.games.filter((g) => g.pick && g.status === "post" && g.won != null), tips = settled.filter(isTip);
  const rate = (xs) => (xs.length ? `${xs.filter((g) => g.won).length}–${xs.filter((g) => !g.won).length} (${pct(xs.filter((g) => g.won).length / xs.length)})` : "no results yet");
  const title = sport === "nfl" ? "NFL Predictions This Week: Win Probabilities for Every Game | ProbaLab" : "NBA Predictions Today: Win Probabilities for Every Game | ProbaLab";
  const description = sport === "nfl"
    ? "NFL predictions for every game this week: win probabilities, quarterback notes and a public, timestamped record of every pick."
    : "NBA predictions for every game: win probabilities that account for injuries, rest and form, with a public, timestamped record of every pick.";
  const intro = sport === "nfl"
    ? `Every NFL game gets a win probability from our model. It rates each team from results and winning margins, adds home field and rest, and checks who is expected to start at quarterback. Picks are posted up to 8 days before kick-off, update as quarterback news comes in, and are frozen at kick-off.`
    : `Every NBA game gets a win probability from our model. It rates each team on the players expected to play that night, then adjusts for injuries, rest and recent form. Picks are posted about 48 hours before game time, update as injury news comes in, and are frozen at game time.`;
  const season = sport === "nfl" ? `${data.season} season` : `${data.season - 1}–${String(data.season).slice(2)} season`;
  const countLine = `${allUp.length} upcoming pick${allUp.length === 1 ? "" : "s"} · ${tips.length ? `<a href="/results?sport=${sport}">Top picks ${esc(rate(tips))} →</a>` : esc(season)}`;
  const bar = renderControlBar({ sport, light: filters.light }, {
    basePath: `/${sport}`, defaultLight: "all", sportHref: sportPageHref, showSuper: sport === "nba", howHtml: lightsDisclosure(sport),
  });
  const emptyHtml = allUp.length
    ? emptyFilterMessage(filters, { basePath: `/${sport}`, sport })
    : `<p class="board-empty">No upcoming ${S} picks yet. ${sport === "nfl" ? "Next week's picks appear up to 8 days before kick-off." : "Picks appear about 48 hours before game time."}</p>`;
  const about = `<section class="board-about"><h2>About these ${S} predictions</h2>
    <p>${intro}</p>
    <p>Green picks (${scaleText(sport).GREEN}) are our top picks. Orange is a lean, red is close to a coin flip. ${settled.length ? `Record so far: all picks ${rate(settled)}; top picks ${rate(tips)}.` : "Our record starts with the first results, and every pick stays on it, win or lose."}</p>
    <p class="board-links"><a href="/results?sport=${sport}">Full record →</a> · <a href="/${sport}/team">All ${S} teams →</a> · <a href="/${sport}/today">${S} this week →</a> · <a href="/#${sport}-predictions">Open the ${S} app view →</a></p>
  </section>`;
  const body = sportBoard({
    crumbs: `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <span>${S} predictions</span></nav>`,
    h1: `${S} predictions`, countLine, bar, emptyHtml, afterHtml: about,
    upcoming: upcoming.map((g) => cardFromFeedGame(g, market)),
    recent: recent.map((g) => cardFromFeedGame(g, null)),
  });
  // list page: an ItemList of links to the game pages (no bare SportsEvent entries here)
  const listed = [...allUp, ...recent].slice(0, 40);
  const jsonld = { "@context": "https://schema.org", "@type": "CollectionPage", name: `${S} predictions`, url: `${ORIGIN}/${sport}`, description,
    mainEntity: { "@type": "ItemList", numberOfItems: listed.length,
      itemListElement: listed.map((g, i) => ({ "@type": "ListItem", position: i + 1, url: ORIGIN + g.path, name: `${g.away_name} vs ${g.home_name} prediction` })) } };
  return shell({ title, description, path: `/${sport}`, body, jsonld });
}

/** Green first inside each day (NFL: week) group, groups in start order. */
function sortGreenFirstByGroup(games, sport) {
  const key = (g) => (sport === "nfl" && g.week != null ? `w${String(g.week).padStart(3, "0")}` : groupLabel({ sport, start: g.start_utc }));
  const order = [];
  const by = new Map();
  for (const g of games) { const k = key(g); if (!by.has(k)) { by.set(k, []); order.push(k); } by.get(k).push(g); }
  return order.flatMap((k) => sortGreenFirst(by.get(k)));
}


// ------------------------------------------------------------------ seo-preview additions
// Green first: Best value as a light is only below the green range, so it is not a higher confidence than green.
const CONF = { GREEN: "High", SUPER: "Medium (Best value)", ORANGE: "Medium", RED: "Low" };
const confLabel = (l) => CONF[l] ?? "Not set";
// last N finished games for a team before a given time, from the feed's own scores
function lastGames(all, team, before, n = 5) {
  return all.filter((x) => x.status === "post" && x.home_score != null && (x.home === team || x.away === team) && x.start_utc < before)
    .sort((a, b) => b.start_utc.localeCompare(a.start_utc)).slice(0, n)
    .map((x) => { const home = x.home === team, us = home ? x.home_score : x.away_score, them = home ? x.away_score : x.home_score;
      return { win: us > them, margin: us - them, home, opp: home ? x.away : x.home, us, them }; });
}
function trendsHtml(g, all) {
  const rows = [[g.away, g.away_name], [g.home, g.home_name]].map(([t, n]) => {
    const xs = lastGames(all, t, g.start_utc);
    if (!xs.length) return `<li><b>${esc(n)}</b>: no finished games yet this season.</li>`;
    const w = xs.filter((x) => x.win).length, avg = xs.reduce((a, x) => a + x.margin, 0) / xs.length;
    const seq = xs.map((x) => `${x.win ? "W" : "L"} ${x.us}–${x.them} ${x.home ? "v" : "@"} ${esc(x.opp)}`).join(", ");
    return `<li><b>${esc(n)}</b>: ${w} win${w === 1 ? "" : "s"} from the last ${xs.length}, average margin ${sgn(avg)} points (${seq}).</li>`;
  });
  const meet = all.filter((x) => x.status === "post" && x.home_score != null && x.start_utc < g.start_utc && ((x.home === g.home && x.away === g.away) || (x.home === g.away && x.away === g.home)));
  return `<section class="panel prose"><h2>Recent results</h2><ul>${rows.join("")}</ul>
    <p>${meet.length ? `These teams have already met ${meet.length} time${meet.length === 1 ? "" : "s"} this season.` : "This is the first meeting between these teams this season."} Results are taken from final scores, most recent first.</p></section>`;
}

// /nba/today: today's games plus the rest of this week, as matchup cards (default view: green first)
export function renderToday(sport, data, reqUrl, market = null) {
  const S = sportName(sport), now = Date.now(), wk = now + 7 * 864e5;
  const filters = parseGameFilters(reqUrl || `https://probalabsports.com/${sport}/today`, { defaultLight: "green" });
  const light = filters.light;
  const allUp = data.games.filter((g) => g.status !== "post" && new Date(g.start_utc).getTime() > now - 4 * 3600e3 && new Date(g.start_utc).getTime() < wk)
    .sort((a, b) => a.start_utc.localeCompare(b.start_utc));
  let up = light === "all"
    ? allUp
    : allUp.filter((g) => g.pick && matchesLightFilter(g, light));
  if (light === "all") up = sortGreenFirstByGroup(up, sport);
  const picked = up.filter((g) => g.pick);
  const strongest = [...picked].sort((a, b) => b.pick_p - a.pick_p)[0];
  const closest = [...picked].sort((a, b) => a.pick_p - b.pick_p)[0];
  const byLight = (l) => allUp.filter((g) => g.pick && g.light === l).length;
  const title = `${S} Predictions Today and This Week: Win Chances for ${allUp.length} Games | ProbaLab`;
  const description = `${S} win chances for ${allUp.length} games over the next 7 days${strongest ? `, led by ${strongest.pick_name} at ${chanceText(strongest.pick_p)}` : ""}. Updated with injury news before every game.`;
  const summary = allUp.filter((g) => g.pick).length ? `<p>Across the next seven days there are ${allUp.length} ${S} games on the schedule, and ${allUp.filter((g) => g.pick).length} already have a model prediction. ${strongest ? `The model's most confident call in this view is ${esc(strongest.pick_name)} (${chanceText(strongest.pick_p)}) in ${esc(strongest.away_name)} vs ${esc(strongest.home_name)} on ${esc(shortDay(strongest.start_utc))}.` : ""} ${closest && closest !== strongest ? `The tightest game in this view is ${esc(closest.away_name)} vs ${esc(closest.home_name)}, where ${esc(closest.pick_name)} are only ${chanceText(closest.pick_p)}.` : ""}</p>
    <p>By light: ${byLight("GREEN")} green${sport === "nba" ? `, ${byLight("SUPER")} Best value` : ""}, ${byLight("ORANGE")} orange and ${byLight("RED")} red. Games without a figure yet get one about 48 hours before the start.</p>`
    : `<p>No ${S} predictions are posted for the next seven days yet.</p>`;
  const bar = renderControlBar({ sport, light }, {
    basePath: `/${sport}/today`, showSport: false, showSuper: sport === "nba", howHtml: lightsDisclosure(sport),
  });
  const about = `<section class="board-about"><h2>This week in the ${S}</h2>${summary}
    <p class="board-links"><a href="/results?sport=${sport}">How accurate is the model? See the results →</a> · <a href="/${sport}/team">All ${S} teams →</a> · <a href="/today">All sports today →</a></p></section>
  <p class="note">Probabilities come from ProbaLab's own model. They are for entertainment, not advice.</p>`;
  const body = sportBoard({
    crumbs: `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/${sport}">${S} predictions</a> › <span>Today and this week</span></nav>`,
    h1: `${S} predictions today and this week`,
    countLine: `${allUp.length} game${allUp.length === 1 ? "" : "s"} in the next 7 days · ${up.length} shown`,
    bar, afterHtml: about,
    upcoming: up.map((g) => cardFromFeedGame(g, market)),
    emptyHtml: emptyFilterMessage({ sport, light }, { basePath: `/${sport}/today` }),
  });
  const jsonld = { "@context": "https://schema.org", "@type": "CollectionPage", name: `${S} predictions today and this week`, url: `${ORIGIN}/${sport}/today`, description,
    mainEntity: { "@type": "ItemList", numberOfItems: allUp.length, itemListElement: allUp.map((g, i) => ({ "@type": "ListItem", position: i + 1, url: ORIGIN + g.path, name: `${g.away_name} vs ${g.home_name} prediction` })) } };
  return shell({ title, description, path: `/${sport}/today`, body, jsonld });
}
// /nba/record: model record and calibration chart from finished games
export function renderRecord(sport, data) {
  const S = sportName(sport);
  const done = data.games.filter((g) => g.pick && g.status === "post" && g.won != null).sort((a, b) => b.start_utc.localeCompare(a.start_utc));
  const n = done.length, w = done.filter((g) => g.won).length;
  const bands = [[0.5, 0.55], [0.55, 0.6], [0.6, 0.65], [0.65, 0.7], [0.7, 0.8], [0.8, 1.01]].map(([lo, hi]) => {
    const xs = done.filter((g) => g.pick_p >= lo && g.pick_p < hi);
    return { lo, hi, n: xs.length, exp: xs.length ? xs.reduce((a, g) => a + g.pick_p, 0) / xs.length : null, hit: xs.length ? xs.filter((g) => g.won).length / xs.length : null };
  });
  const brier = n ? done.reduce((a, g) => a + (g.pick_p - (g.won ? 1 : 0)) ** 2, 0) / n : null;
  const expW = done.reduce((a, g) => a + g.pick_p, 0);
  const lights = ["GREEN", "SUPER", "ORANGE", "RED"].map((l) => { const xs = done.filter((g) => g.light === l); return [l, xs.length, xs.filter((g) => g.won).length]; });
  // SVG calibration chart: x = predicted chance, y = actual win rate, dot size = games
  const W = 560, Hh = 360, pad = 44, X = (p) => pad + ((p - 0.5) / 0.5) * (W - 2 * pad), Y = (p) => Hh - pad - p * (Hh - 2 * pad);
  const grid = [0, 0.25, 0.5, 0.75, 1].map((v) => `<line x1="${pad}" x2="${W - pad}" y1="${Y(v)}" y2="${Y(v)}" stroke="#1e293b"/><text x="${pad - 8}" y="${Y(v) + 4}" text-anchor="end" fill="#94a3b8" font-size="11">${v * 100}%</text>`).join("")
    + [0.5, 0.6, 0.7, 0.8, 0.9, 1].map((v) => `<text x="${X(v)}" y="${Hh - pad + 18}" text-anchor="middle" fill="#94a3b8" font-size="11">${Math.round(v * 100)}%</text>`).join("");
  const dots = bands.filter((b) => b.n).map((b) => `<circle cx="${X(b.exp).toFixed(1)}" cy="${Y(b.hit).toFixed(1)}" r="${(4 + Math.sqrt(b.n) * 2).toFixed(1)}" fill="#19e3ff" fill-opacity=".75"><title>${Math.round(b.lo * 100)}–${Math.min(100, Math.round(b.hi * 100))}%: predicted ${pct(b.exp)}, happened ${pct(b.hit)} (${b.n} games)</title></circle>`).join("");
  const chart = `<svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="Calibration chart: predicted chance against how often it happened">${grid}
    <line x1="${X(0.5)}" y1="${Y(0.5)}" x2="${X(1)}" y2="${Y(1)}" stroke="#ff2fc0" stroke-dasharray="5 5"/>${dots}
    <text x="${W / 2}" y="${Hh - 6}" text-anchor="middle" fill="#94a3b8" font-size="12">Model's chance for the predicted winner</text>
    <text x="14" y="${Hh / 2}" transform="rotate(-90 14 ${Hh / 2})" text-anchor="middle" fill="#94a3b8" font-size="12">How often it happened</text></svg>`;
  const tbl = `<div class="tablewrap"><table class="cal"><thead><tr><th>Model chance</th><th>Games</th><th>Average prediction</th><th>Actually won</th></tr></thead><tbody>${bands.filter((b) => b.n).map((b) => `<tr><td>${Math.round(b.lo * 100)}–${Math.min(100, Math.round(b.hi * 100))}%</td><td>${b.n}</td><td>${pct(b.exp)}</td><td>${pct(b.hit)}</td></tr>`).join("")}</tbody></table></div>`;
  const title = `${S} Prediction Record and Calibration ${data.season - 1}–${String(data.season).slice(2)} | ProbaLab`;
  const description = `Every ${S} prediction ProbaLab has made this season: ${w} of ${n} correct (${n ? pct(w / n) : "0%"}), with a calibration chart showing how often each predicted chance came true.`;
  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/${sport}">${S} predictions</a> › <span>Record</span></nav>
  <p class="eyebrow">// ${S} · model record · ${n} finished games</p>
  <h1>${S} prediction record</h1>
  <p>Every ${S} prediction stays on this page once the game finishes, right or wrong. So far this season the model has named the winner in <b>${w} of ${n}</b> games (${n ? pct(w / n) : "0%"}). Its own figures said to expect about ${expW.toFixed(1)} correct, so it is running ${w >= expW ? `${(w - expW).toFixed(1)} ahead of` : `${(expW - w).toFixed(1)} behind`} what it forecast.</p>
  <section class="panel"><h2>Calibration: when we said 70%, did it happen 70% of the time?</h2>
    ${chart}
    <p>Each dot groups games by the chance the model gave its predicted winner. A dot on the dashed diagonal means those chances came true exactly as often as stated; bigger dots hold more games. The accuracy score (average squared error, lower is better) is <b>${brier == null ? "n/a" : brier.toFixed(3)}</b>, against 0.250 for a coin flip.</p>
    ${tbl}
    <p class="small">Early-season groups are small, so single results move the dots a lot. The chart fills in as the season goes on.</p></section>
  <section class="panel"><h2>By confidence level</h2><ul>${lights.filter(([, c]) => c).map(([l, c, k]) => `<li>${chip(l)} ${esc(confLabel(l))} confidence: ${k} of ${c} correct (${pct(k / c)})</li>`).join("")}</ul></section>
  ${signupMain("record")}
  <section class="panel"><h2>Latest finished games</h2><ul class="games">${done.slice(0, 20).map(gameRow).join("")}</ul></section>
  <p class="note">Probabilities come from ProbaLab's own model. They are for entertainment, not advice.</p>`;
  const jsonld = { "@context": "https://schema.org", "@type": "WebPage", name: `${S} prediction record`, url: `${ORIGIN}/${sport}/record`, description };
  return shell({ title, description, path: `/${sport}/record`, body, jsonld, signup: false }); // body has signupMain
}

export function notFound() {
  return html(shell({ title: "Page not found | ProbaLab", description: "This page doesn't exist.", path: "/404", noindex: true,
    body: `<h1>Page not found</h1><section class="panel"><p>That page doesn't exist, or the game is from an older season.</p><p><a href="/nba">NBA predictions</a> · <a href="/nfl">NFL predictions</a> · <a href="/">Home</a></p></section>` }), 404, 60);
}

// ------------------------------------------------------------------ sport route handler
// Rendered pages are cached at the edge (caches.default) so most hits skip the feed parse and render entirely.
// Hub and game pages ignore the query string, so their key is the path. /<sport>/today reads ?light= (and ?sport=),
// so its key carries the canonical filter query and only the default view is kept (see todayCachePlan).
const PAGE_TTL = 60;
const ORIGINAL_CC = "x-pl-origin-cache-control";
export function sportPageCachePlan(url) {
  const u = new URL(url);
  const rest = u.pathname.split("/").filter(Boolean).slice(1);
  if (rest.length === 1 && rest[0] === "today") return todayCachePlan(u, { ignoreSport: true });
  if (!rest.length) return todayCachePlan(u, { ignoreSport: true, defaultLight: "all" }); // hub: ?light= filter, All lights by default
  return { key: `${u.origin}${u.pathname}`, ttl: PAGE_TTL };
}
/** The edge copy carries an edge-only max-age; give the browser back the page's own cache-control (max-age=0). */
function fromEdge(hit) {
  const r = new Response(hit.body, hit);
  const cc = r.headers.get(ORIGINAL_CC);
  r.headers.delete(ORIGINAL_CC);
  r.headers.set("cache-control", cc || "no-cache");
  return r;
}
export async function handleSport(ctx, sport) {
  const plan = sportPageCachePlan(ctx.request.url);
  const cache = plan.ttl && typeof caches !== "undefined" ? caches.default : null;
  const pkey = new Request(plan.key, { method: "GET" });
  if (cache) { const hit = await cache.match(pkey); if (hit) return fromEdge(hit); }
  let res = await renderSport(ctx, sport);
  if (!plan.ttl && res.status === 200 && res.headers.get("content-type")?.startsWith("text/html")) {
    // not page-cached, so no shared cache may keep it either: every filter view is current
    res = new Response(res.body, res);
    res.headers.set("cache-control", "no-cache");
  }
  if (cache && res.status === 200) {
    const toCache = new Response(res.clone().body, res);
    toCache.headers.set(ORIGINAL_CC, res.headers.get("cache-control") || "no-cache");
    toCache.headers.set("cache-control", `public, max-age=${plan.ttl}`);
    ctx.waitUntil(cache.put(pkey, toCache));
  }
  return res;
}
async function renderSport(ctx, sport) {
  const parts = ctx.params.path ?? [];
  const p = Array.isArray(parts) ? parts : [parts];
  if ((p[0] === "record" || p[0] === "record.csv" || p[0] === "results" || p[0] === "results.csv") && p.length === 1) {
    const { handleSportRecordRequest } = await import("./record-pages.js");
    const rec = await handleSportRecordRequest(ctx, sport);
    if (rec) return rec;
  }
  let feed;
  try { feed = await getFeed(ctx, sport); } catch (e) {
    return html(shell({ title: "Predictions are loading | ProbaLab", description: "Please try again in a minute.", path: `/${sport}`, noindex: true,
      body: `<h1>Back in a minute</h1><section class="panel"><p>We couldn't load the predictions just now. Please refresh in a minute.</p></section>` }), 503, 0);
  }
  const data = gamesOf(sport, feed);
  const boardMarket = async () => {
    try { const r = await ctx.env.ASSETS.fetch(new URL("/data/market-implied.json", ctx.request.url)); return marketIndex(r.ok ? await r.json() : { games: [] }); }
    catch (e) { return null; }
  };
  if (!p.length || p[0] === "") return html(renderHub(sport, data, { reqUrl: ctx.request.url, market: await boardMarket() }));
  if (p[0] === "today" && p.length === 1) return html(renderToday(sport, data, ctx.request.url, await boardMarket()));
  if (p[0] === "team" && (p.length === 1 || p.length === 2)) {
    const { renderTeamIndex, renderTeamPage, resolveTeamSlug } = await import("./teams.js");
    if (p.length === 1) return html(renderTeamIndex(sport, data));
    const hit = resolveTeamSlug(sport, data, p[1]);
    if (!hit) return notFound();
    if (hit.redirect) return Response.redirect(new URL(hit.redirect, ctx.request.url).toString(), 301);
    data.injuries = await getInjuries(ctx, sport);
    return html(renderTeamPage(sport, data, hit.team));
  }
  if (p.length > 1) return notFound();
  const id = idFromSlug(p[0]);
  const g = id && data.games.find((x) => x.game_id === id);
  if (!g) return notFound();
  if (p[0] !== g.path.split("/").pop()) return Response.redirect(new URL(g.path, ctx.request.url).toString(), 301);
  let review = null;
  try { const r = await ctx.env.ASSETS.fetch(new URL(`/data/${sport}-reviews.json`, ctx.request.url)); if (r.ok) review = ((await r.json()).games ?? {})[g.game_id] ?? null; } catch (e) {}
  const inj = g.status === "post" ? null : await getInjuries(ctx, sport);
  return html(renderGame(g, data.games, records(data.games), review, inj));
}

// Phase 2.1 (5 Dec 2026): matchup cards, control bar, team palette, /results scoreboard, paused-sport purge.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  matchupCard, gaugeSvg, priceStrip, shieldSvg, marketIndex, cardFromFeedGame, lightsDisclosure, foundingBridge, sportBoard,
} from "../functions/_shared/matchup-card.js";
import { teamColor, teamMonogram, inkOn, TEAM_COLORS } from "../functions/_shared/teams.js";
import { renderControlBar } from "../functions/_shared/game-filters.js";
import { scoreboard, sparkSeries, sparklineSvg } from "../functions/_shared/record-pages.js";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");

// ---------------------------------------------------------------- palette + monograms
for (const sport of ["nba", "nfl", "nhl"]) assert.ok(Object.keys(TEAM_COLORS[sport]).length >= 30, `${sport}: every team has a colour`);
assert.equal(teamColor("nba", "BOS"), "#007A33");
assert.equal(teamColor("nhl", "lak"), teamColor("nhl", "LA"), "code aliases share a colour");
assert.equal(teamColor("nba", "XYZ"), "#2B3A52", "unknown team: neutral slate");
assert.equal(teamMonogram("nba", "GS"), "GSW");
assert.equal(teamMonogram("nba", "UTAH"), "UTA");
assert.equal(teamMonogram("nhl", "TB"), "TBL");
assert.equal(teamMonogram("nfl", "KC"), "KC");
assert.equal(teamMonogram("nhl", "", "Seattle Kraken"), "SK");
assert.equal(inkOn("#C4CED4"), "#07090E", "dark ink on Spurs silver");
assert.equal(inkOn("#002B5C"), "#FFFFFF");
assert.match(shieldSvg("nba", "BOS", "Boston Celtics"), /--tc:#007A33;--tc-ink:#FFFFFF[\s\S]*>BOS<\/text>/);

// ---------------------------------------------------------------- radial gauge
const g78 = gaugeSvg(0.7849, "GREEN");
assert.match(g78, /stroke-dasharray="78 100"/, "arc = the shown (rounded-down) chance");
assert.match(g78, /aria-label="Win chance 78%"/);
assert.match(g78, />78<small>%<\/small></);
assert.doesNotMatch(gaugeSvg(null, ""), /mc-g-fill/, "no arc without a chance");

// ---------------------------------------------------------------- pricing strip: matching decimals + edge
const strip = priceStrip({ p: 0.685, marketP: 0.621, showMarket: true });
assert.match(strip, /Fair<\/span> <b>1\.46<\/b>/);
assert.match(strip, /Market<\/span> <b>1\.61<\/b>/);
assert.match(strip, /\+6\.4% <span class="mc-pk">edge/);
assert.match(strip, /mc-edge-strong/, "+3 points or more: strong edge");
assert.match(strip, /class="mc-edgebar"[\s\S]*scaleX\(0\.640\)/, "edge bar when the market beats our fair price");
const neg = priceStrip({ p: 0.55, marketP: 0.6, showMarket: true });
assert.match(neg, /mc-edge-neg/);
assert.doesNotMatch(neg, /mc-edgebar/, "no bar when the market is shorter than fair");
const stale = priceStrip({ p: 0.7, marketP: 0.6, showMarket: false });
assert.match(stale, /Fair<\/span> <b>1\.43<\/b>/);
assert.doesNotMatch(stale, /Market|edge/, "stale market file: fair only");

// ---------------------------------------------------------------- the card
const now = Date.now();
const iso = new Date(now + 3600e3).toISOString();
const feedGame = {
  sport: "nba", game_id: "9001", path: "/nba/a-vs-b-1", start_utc: iso, away: "SA", home: "DAL",
  away_name: "San Antonio Spurs", home_name: "Dallas Mavericks", pick: "SA", pick_name: "San Antonio Spurs", pick_p: 0.775,
  light: "GREEN", best_value: true, status: "pre", injury_warning: true, injury_note: "Murray is uncertain (GTD).",
};
const market = marketIndex({ generated_utc: new Date(now - 3600e3).toISOString(), games: [{ sport: "nba", game_id: "9001", market_home: 0.3, market_away: 0.7 }] }, now);
assert.equal(market.fresh, true);
const card = matchupCard(cardFromFeedGame(feedGame, market));
assert.match(card, /^<article class="mc mc-l-GREEN mc-value"/, "green + 7.5 points over the market");
for (const a of ['data-sport="nba"', `data-start="${iso}"`, 'data-game="9001"', 'data-abbr="SA|DAL"', 'data-pick="San Antonio Spurs"', 'data-p="0.7750"', 'data-light="GREEN"', 'data-bv="1"', 'data-fair="1.29"', 'data-mkt="1.43"', 'data-value="+7.5%"']) assert.ok(card.includes(a), a);
assert.match(card, /<a class="mc-hit" href="\/nba\/a-vs-b-1" aria-label="San Antonio Spurs at Dallas Mavericks, [^"]+Our pick San Antonio Spurs, 77%, Green, also Best value">/);
assert.match(card, /<span class="mc-pill">Green<\/span><span class="mc-bv"/);
assert.match(card, /class="mc-team is-pick">[\s\S]*San Antonio Spurs<\/span><span class="mc-tag">Pick<\/span>/);
assert.match(card, /<details class="mc-inj"><summary>[\s\S]*1 key injury[\s\S]*<p>Murray is uncertain \(GTD\)\.<\/p><\/details>/, "Injury watch: one-line fold");
assert.doesNotMatch(card, /⚠️/, "warning icon is SVG, not an emoji font");
const done = matchupCard(cardFromFeedGame({ ...feedGame, status: "post", won: true, away_score: 118, home_score: 109 }, market));
assert.match(done, /mc-done/);
assert.match(done, /<span class="mc-res-pill">✓ 118–109<\/span>/, "settled: compact result pill");
assert.doesNotMatch(done, /mc-gauge|mc-price|mc-inj/, "settled: no gauge, prices or injury fold");
assert.match(matchupCard(cardFromFeedGame({ ...feedGame, pick: null, pick_p: null, light: null }, null)), /Pick soon/);

// board chrome
assert.match(lightsDisclosure("all"), /^<details class="lights-how"><summary>How lights work<\/summary>/);
assert.match(foundingBridge(), /Founding Pass desks[\s\S]*John's Tips, Closing Line Sniper &amp; NFL Totals[\s\S]*href="\/join"/);
assert.equal((foundingBridge().match(/<a /g) || []).length, 1, "a single CTA");
const board = sportBoard({ crumbs: "", h1: "NBA predictions", countLine: "", bar: "", upcoming: [cardFromFeedGame(feedGame, null)], recent: [], emptyHtml: "" });
assert.match(board, /<div class="mc-grid today-games">/);

// ---------------------------------------------------------------- control bar: live sports only, sentence case
const bar = renderControlBar({ sport: "all", light: "green" }, { counts: { all: 3, nba: 2, nfl: 0, nhl: 1 }, howHtml: lightsDisclosure() });
assert.deepEqual([...bar.matchAll(/class="seg-btn[^"]*"[^>]*>([^<]+)/g)].map((m) => m[1]), ["All", "NBA", "NFL", "NHL", "Green", "All", "Best value", "Orange", "Red"]);
assert.match(bar, /NFL<span class="seg-n">0<\/span>/);
assert.match(bar, /seg-btn seg-dim" href="\/today\?sport=nfl"/, "a sport with no games in view is dimmed, still a link");
assert.doesNotMatch(bar, /EPL|Champ|Tennis|Props/);
const hubBar = renderControlBar({ sport: "nba", light: "all" }, { basePath: "/nba", defaultLight: "all", sportHref: (id) => (id === "all" ? "/today" : `/${id}`) });
assert.match(hubBar, /href="\/today">All</);
assert.match(hubBar, /class="seg-btn on" href="\/nba" aria-current="true">NBA</);
assert.match(hubBar, /href="\/nba\?light=green">Green</, "hub default is All lights, so Green carries the param");
assert.match(hubBar, /class="seg-btn on" href="\/nba" aria-current="true">All</);

// ---------------------------------------------------------------- /today source: NBA, NFL, NHL only; no kicker or key wall
const todaySrc = read("functions/today.js");
assert.doesNotMatch(todaySrc, /epl-picks|championship-picks|tennis-picks/, "/today reads no paused-sport files");
assert.doesNotMatch(todaySrc, /\/\/ next 24 hours|legend-line|HOW_TO/, "no kicker, no light-key wall");
assert.match(todaySrc, /foundingBridge\(\)/);

// ---------------------------------------------------------------- /results scoreboard + sparkline
const rows = [
  { sport: "nba", light: "GREEN", won: true, start_utc: "2026-11-01T00:00:00Z", posted_price: 1.5 },
  { sport: "nba", light: "GREEN", won: false, start_utc: "2026-11-02T00:00:00Z", posted_price: 1.6 },
  { sport: "nba", light: "SUPER", won: true, start_utc: "2026-11-03T00:00:00Z", posted_price: 2.2 },
  { sport: "nba", light: "ORANGE", won: false, start_utc: "2026-11-03T00:00:00Z", posted_price: 1.9 },
];
assert.deepEqual(sparkSeries(rows).pts.map((v) => Math.round(v * 100) / 100), [0.5, -0.5, 0.7]);
assert.equal(sparkSeries(rows).kind, "units");
assert.equal(sparkSeries(rows.map((r) => ({ ...r, posted_price: null }))).kind, "net", "no prices: net wins");
assert.match(sparklineSvg([0.5, -0.5, 0.7], "nba"), /class="sb-spark sb-up"[\s\S]*<path class="sb-line" d="M/);
assert.match(sparklineSvg([-1, -2], "x"), /sb-down/);
assert.equal(sparkSeries(rows, 20).kind, "net", "too few priced picks for a units line: net wins");
const sb = scoreboard([
  { sport: "nba", name: "NBA", season: "2026–27", rows },
  { sport: "epl", name: "Premier League", season: "2026–27", rows: [{ sport: "epl", light: "GREEN", won: true, start_utc: "2026-11-01T00:00:00Z" }] },
  { sport: "nhl", name: "NHL", season: "2026–27", rows: [] },
], { minPriced: 1 });
const small = scoreboard([{ sport: "nba", name: "NBA", season: "2026–27", rows }]);
assert.match(small, /<b class="">—<\/b><span>Units<\/span>/, "fewer than 20 priced picks: no units headline");
assert.match(small, /units from 20 priced picks/);
assert.deepEqual([...sb.matchAll(/data-sport="(\w+)"/g)].map((m) => m[1]), ["nba", "nhl"], "live sports only, in order");
assert.match(sb, /<b>50<small>%<\/small><\/b><span>Green win rate<br>1–1<\/span>/);
assert.match(sb, /<b class="pos">\+0\.7u<\/b><span>Units<\/span>/);
assert.match(sb, /<b class="pos">\+23\.3%<\/b><span>ROI<\/span>/);
assert.doesNotMatch(sb, /Premier League|Championship|Tennis|Props/);

// ---------------------------------------------------------------- header + service worker
const nav = read("site-nav.css");
assert.match(nav, /header\.site-head \{\s*position: sticky; top: 0; z-index: 50;[\s\S]*background: rgba\(7, 9, 14, 0\.96\);[\s\S]*backdrop-filter: blur\(12px\);[\s\S]*border-bottom: 1px solid var\(--border/);
assert.match(read("phone.css"), /html\.pf header\.site-head \{ top: 0; z-index: 50;[^}]*rgba\(7, 9, 14, 0\.96\)/);
assert.match(read("page.css"), /\.mc \{[^}]*transition: transform var\(--dur\)/, "card motion: transform only, 160ms token");

console.log("phase21-board.test.mjs ok");

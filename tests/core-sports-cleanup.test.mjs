// chore/core-sports-and-props-cleanup + chore/hide-epl-core-three-only (29 Nov 2026): NBA, NFL and NHL only, props
// paused, EPL / Championship / tennis hidden with their past results still reachable, Discord-only social CTAs.
import assert from "node:assert/strict";
import { onRequest as propsMiddleware } from "../functions/props/_middleware.js";
import { onRequest as propsCatchAll } from "../functions/props/[[path]].js";
import { onRequestGet as tennisGet } from "../functions/tennis/[[path]].js";
import { onRequestGet as champGet } from "../functions/championship/[[path]].js";
import { renderFilterBar, parseGameFilters, PILL_SPORTS } from "../functions/_shared/game-filters.js";
import { NAV_LINKS, NAV_SPORTS, renderHeader, shell } from "../functions/_shared/site.js";
import { onRequestGet as eplGet } from "../functions/epl/[[path]].js";
import { onRequestGet as plGet } from "../functions/premier-league/[[path]].js";
import { PAUSED_TODAY } from "../functions/today.js";
import { keyGreenSummary, keyOrangeSummary } from "../functions/_shared/lights.js";
import { readFileSync } from "node:fs";

const ctx = (path, params = {}) => ({ request: new Request("https://probalabsports.com" + path), params, env: {}, next: () => { throw new Error("props route must not run"); } });

// /props* -> home, never the board
for (const p of ["/props/nba", "/props/nfl", "/props/nhl", "/props/results", "/props/results.csv", "/props/nba/player/123"]) {
  const r = await propsMiddleware(ctx(p));
  assert.equal(r.status, 302, p);
  assert.equal(r.headers.get("location"), "https://probalabsports.com/", p);
}
assert.equal((await propsCatchAll(ctx("/props"))).headers.get("location"), "https://probalabsports.com/");

// paused sports: hub / app / team pages -> home; /results and /record.csv still reach the historical record
for (const [get, sp] of [[tennisGet, "tennis"], [champGet, "championship"]]) {
  for (const parts of [[], ["app"], ["team", "x"]]) {
    const r = await get(ctx(`/${sp}/${parts.join("/")}`, { path: parts }));
    assert.equal(r.status, 302);
    assert.equal(r.headers.get("location"), "https://probalabsports.com/", `${sp}/${parts.join("/")}`);
  }
  const rec = await get(ctx(`/${sp}/results`, { path: ["results"] }));
  assert.equal(rec.status, 302);
  assert.match(rec.headers.get("location"), new RegExp(`/results\\?sport=${sp}`), `${sp}/results keeps the record`);
}

// /epl* and /premier-league* (hidden 29 Nov 2026): home, except the historical record
for (const [get, base] of [[eplGet, "epl"], [plGet, "premier-league"]]) {
  for (const parts of [[], ["app"], ["team"], ["team", "arsenal"], ["arsenal-v-chelsea-prediction-2026-11-30-1"]]) {
    const r = await get(ctx(`/${base}/${parts.join("/")}`, { path: parts }));
    assert.equal(r.status, 302, `${base}/${parts.join("/")}`);
    assert.equal(r.headers.get("location"), "https://probalabsports.com/", `${base}/${parts.join("/")}`);
  }
  const rec = await get(ctx(`/${base}/results`, { path: ["results"] }));
  assert.match(rec.headers.get("location"), /\/results\?sport=epl/, `${base}/results keeps the EPL record`);
}

// sport pills: NBA, NFL and NHL only; old ?sport=epl|championship links still filter (and show their own pill)
assert.deepEqual(PILL_SPORTS, ["nba", "nfl", "nhl"]);
const bar = renderFilterBar({ sport: "all", light: "green" });
assert.ok(!/Champ|Tennis|EPL/.test(bar) && /NBA/.test(bar) && /NHL/.test(bar));
assert.equal(parseGameFilters("https://probalabsports.com/results?sport=epl").sport, "epl");
assert.match(renderFilterBar({ sport: "epl", light: "green" }), /aria-current="true">EPL</);
assert.ok(PAUSED_TODAY.has("epl"), "/today leaves out the EPL section");

// light key copy: no 55%+ three-way soccer line anywhere it is shown
assert.equal(keyGreenSummary(), "65%+ in the NBA, NFL and NHL");
assert.ok(!/Premier League|55%\+/.test(keyGreenSummary() + keyOrangeSummary()));
assert.equal(parseGameFilters("https://probalabsports.com/today?sport=championship").sport, "championship");
assert.match(renderFilterBar({ sport: "championship", light: "green" }), /aria-current="true">Champ</);

// nav, footer and head: no props, no X, no paused sports
assert.ok(!NAV_LINKS.some(([h]) => h.startsWith("/props")));
assert.deepEqual(NAV_SPORTS.map(([, t]) => t), ["NBA", "NFL", "NHL"]);
const head = renderHeader("/");
assert.ok(!/\/props|x\.com|Championship|Tennis|College Basketball|\/epl|EPL|Premier League/.test(head));
const page = shell({ title: "T", description: "D", path: "/", body: "<p>x</p>" });
// the footer keeps one legal line, "Not affiliated with ... the Premier League or any team": drop it before checking
const pageNoDisclaimer = page.replace(/Not affiliated with[^<]*/, "");
assert.ok(!/x-cta|x\.com\/probalabsports|\/props|Championship|Tennis|\/epl|EPL|Premier League/.test(pageNoDisclaimer), "shell: Discord-only CTAs, core-sport links");

// static pages: no EPL in nav, footer links, <title>, meta or OpenGraph
for (const f of ["index.html", "404.html", "contact.html", "privacy.html", "terms.html"]) {
  const s = readFileSync(new URL("../" + f, import.meta.url), "utf8");
  assert.ok(!/href="\/epl|EPL \(beta\)|>Premier League</.test(s), `${f}: no EPL links`);
  const headTags = (s.match(/<title>[^<]*<\/title>|<meta [^>]*(description|title)[^>]*>/g) || []).join("\n");
  assert.ok(!/EPL|Premier League/.test(headTags), `${f}: no EPL in title / meta / OG`);
}
assert.ok(!/Premier League/.test(readFileSync(new URL("../site.webmanifest", import.meta.url), "utf8")), "manifest");
console.log("core-sports-cleanup.test.mjs ok");

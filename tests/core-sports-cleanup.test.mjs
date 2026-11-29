// chore/core-sports-and-props-cleanup (29 Nov 2026): core sports (NBA, NFL, NHL) + EPL beta, props paused,
// Championship / tennis paused with their past results still reachable, Discord-only social CTAs.
import assert from "node:assert/strict";
import { onRequest as propsMiddleware } from "../functions/props/_middleware.js";
import { onRequest as propsCatchAll } from "../functions/props/[[path]].js";
import { onRequestGet as tennisGet } from "../functions/tennis/[[path]].js";
import { onRequestGet as champGet } from "../functions/championship/[[path]].js";
import { renderFilterBar, parseGameFilters, PILL_SPORTS } from "../functions/_shared/game-filters.js";
import { NAV_LINKS, NAV_SPORTS, renderHeader, shell } from "../functions/_shared/site.js";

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

// sport pills: core + EPL only; old ?sport=championship links still filter (and show their own pill)
assert.deepEqual(PILL_SPORTS, ["nba", "nfl", "nhl", "epl"]);
const bar = renderFilterBar({ sport: "all", light: "green" });
assert.ok(!/Champ|Tennis/.test(bar) && /NBA/.test(bar) && /EPL/.test(bar));
assert.equal(parseGameFilters("https://probalabsports.com/today?sport=championship").sport, "championship");
assert.match(renderFilterBar({ sport: "championship", light: "green" }), /aria-current="true">Champ</);

// nav, footer and head: no props, no X, no paused sports
assert.ok(!NAV_LINKS.some(([h]) => h.startsWith("/props")));
assert.deepEqual(NAV_SPORTS.map(([, t]) => t), ["NBA", "NFL", "NHL", "EPL (beta)"]);
const head = renderHeader("/");
assert.ok(!/\/props|x\.com|Championship|Tennis|College Basketball/.test(head));
const page = shell({ title: "T", description: "D", path: "/", body: "<p>x</p>" });
assert.ok(!/x-cta|x\.com\/probalabsports|\/props|Championship|Tennis/.test(page), "shell: Discord-only CTAs, core-sport links");
console.log("core-sports-cleanup.test.mjs ok");

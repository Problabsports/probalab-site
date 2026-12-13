// Share cards and the home page's raw HTML (3 Dec 2026): NBA · NFL · NHL card under a new file name (X caches by URL),
// /members gets its own Founding Pass card, and the static home HTML has no "Loading…" text for crawlers to quote.
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";
import { shell, OG_IMAGE } from "../functions/_shared/site.js";
import { onRequestGet as members } from "../functions/members/index.js";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
assert.equal(OG_IMAGE, "/og-image-v2.png");
for (const f of ["og-image-v2.png", "og-members.png", "og-members-v2.png"]) {
  assert.ok(existsSync(new URL(`../${f}`, import.meta.url)) && statSync(new URL(`../${f}`, import.meta.url)).size > 20000, `${f} shipped`);
}
const page = shell({ title: "T", description: "D", path: "/x", body: "" });
assert.match(page, /<meta property="og:image" content="https:\/\/probalabsports\.com\/og-image-v2\.png">/);
assert.match(page, /<meta name="twitter:image" content="https:\/\/probalabsports\.com\/og-image-v2\.png">/);
const m = await (await members({ request: new Request("https://probalabsports.com/members"), env: {} })).text();
assert.match(m, /og:image" content="https:\/\/probalabsports\.com\/og-members-v2\.png"/);
assert.match(m, /twitter:image" content="https:\/\/probalabsports\.com\/og-members-v2\.png"/);
// 13 Dec 2026: the members share card shows only the single ProbaLab Members system
const ogSrc = read("tools/og/og-members.html");
assert.match(ogSrc, /The ProbaLab <em>System\.<\/em>/);
assert.match(ogSrc, /NBA · NFL · NHL/);
assert.match(ogSrc, /US\$29\/MO/);
assert.doesNotMatch(ogSrc, /John|Sniper|NFL Totals|4 live desks|TIPSTER/i);
for (const f of ["index.html", "404.html", "contact.html", "privacy.html", "terms.html"]) {
  assert.ok(!read(f).includes("/og-image.png\""), `${f}: no old card URL`);
}
const og = read("tools/og/og-image.html");
assert.match(og, /NBA · NFL · NHL WIN PREDICTIONS/);

const idx = read("index.html");
assert.ok(!/Loading the top pick/.test(idx), "no loading text in the raw home HTML");
assert.match(idx, /<a class="hp-pick hp-pick-slot" href="\/today">/, "top-pick placeholder is a real link");
assert.ok(!idx.includes('<div class="sportgrid" aria-hidden="true"></div>'), "sport grid has real links before JS");
for (const s of ["nba", "nfl", "nhl"]) assert.ok(idx.includes(`<a class="sport-tile live" href="/${s}">`), s);
console.log("og-and-home-skeleton.test.mjs ok");

// desks-summary builder (run hourly by the mini's site-data job): local files only, never stale on the home strip
const builder = read("tools/build_desks_summary.py");
assert.ok(!/supabase|urllib|requests|http\.client|socket/i.test(builder.replace(/^\s*#.*$/gm, "").replace(/"""[\s\S]*?"""/g, "")), "builder makes no network call");
const keep = Number(builder.match(/^KEEP_HOURS = (\d+)/m)[1]);
assert.ok(keep > 0 && keep < 48, "kept file is always younger than the strip's 48 h stale cut-off");
// one display name for John's desk everywhere a visitor reads it
for (const f of ["free-board.js", "tools/build_desks_summary.py", "functions/members/index.js", "functions/members/welcome.js", "functions/_shared/password-setup.js", "index.html"]) {
  assert.ok(!read(f).includes("John's Desk"), `${f}: "John's Tips", not "John's Desk"`);
}
// 13 Dec 2026: the home strip shows the single ProbaLab Members system, which the builder still writes first.
assert.ok(read("free-board.js").includes(`["probalab", "ProbaLab Members"]`) && builder.includes(`("probalab", "ProbaLab"`), "strip and builder agree");
assert.ok(builder.includes('"roi_pct"'), "builder writes ROI for the system record");
console.log("desks builder + John's Tips label ok");

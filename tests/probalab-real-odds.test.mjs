// fix/probalab-desk-real-odds (18 Dec 2026):
// A. ProbaLab card / desk / members copy: graded at real bookmaker odds; no fair price, Super, paper, bookie, $1.46,
//    minimum price or bookmaker names.
// B. ProbaLab desk sport filters: NBA, NFL, NHL only (owner-only desks keep the full list).
// C. Unpriced line under the headline.
// D. Non-owners read only tips_page_snapshot 'probalab' (lobby and desk); owners unchanged.
// F. A pick under 65% never shows "65%" (chances round down, like their light).
// G. Injury warning pills under Fair price: red for ruled out, amber for questionable; the % stays.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { onRequestGet as membersGet } from "../functions/members/index.js";
import { tipsDeskBody, sportOptions } from "../functions/_shared/members-tips-desk.js";
import { injuryPills as srvPills, injuryPillTexts, injuryPillsHtml } from "../functions/_shared/injury-warning.js";
import { matchupCard } from "../functions/_shared/matchup-card.js";
import { renderGame } from "../functions/_shared/site.js";

const require = createRequire(import.meta.url);
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const M = require("../members-tips-model.js");
const LT = require("../lights.js");
const P = require("../phone-core.js");

// ---------------------------------------------------------------- A. copy
const BANNED = [/fair price/i, /\bsuper\b/i, /\bpaper\b/i, /bookie/i, /\$?1\.46\b/, /minimum price|price floor|min(imum)? \$/i,
  /sportsbet|ladbrokes|pointsbet|\bneds\b|bet365|unibet|\bTAB\b|pinnacle|betfair/i];
const pl = M.TIPSTERS.probalab;
for (const k of ["focus", "pitch", "blurb", "countNote", "openNote"]) {
  for (const re of BANNED) assert.ok(!re.test(pl[k] || ""), `probalab ${k} must not match ${re}: ${pl[k]}`);
}
assert.equal(pl.pitch, "Qualified ProbaLab picks across NBA, NFL, and NHL, graded at real Australian bookmaker odds.");
assert.equal(pl.blurb, pl.pitch);
assert.equal(pl.countNote, "Every settled pick counts, wins and losses both, 1 unit each at real bookmaker odds. Games with no price on file are left out of the units and listed.");
assert.match(pl.countNote, /real bookmaker odds/);

const lobby = read("members-lobby.js");
const card = lobby.slice(lobby.indexOf('id: "probalab"'), lobby.indexOf("})", lobby.indexOf('id: "probalab"')));
assert.match(card, /pitch: "Qualified ProbaLab picks across NBA, NFL, and NHL, graded at real Australian bookmaker odds\."/);
assert.match(card, /footnote: "Every settled pick counts, 1 unit at real bookmaker odds, wins and losses both\."/);
for (const re of BANNED) assert.ok(!re.test(card), `lobby ProbaLab card must not match ${re}`);

const page = await (await membersGet({ env: { ASSETS: { fetch: async () => new Response("{}", { status: 404 }) } }, request: new Request("https://x.test/members") })).text();
const sys = page.match(/<section class="panel" id="probalabSystem">[\s\S]*?<\/section>/)[0];
assert.match(sys, /records every one at real bookmaker odds \(the best available price before the start\): 1 unit per pick/);
assert.match(page, /The ProbaLab System records 1 unit per pick at real bookmaker odds/);
assert.ok(!/at the price taken|site fair price|site's fair price/.test(page + lobby + read("members-tips-model.js")), "old price-taken / fair price wording gone");
assert.ok(!/\$?1\.46\b/.test(sys + card), "no price floor in members copy");

// ---------------------------------------------------------------- B. sports
assert.equal(sportOptions("probalab"), '<option value="">All</option><option>NBA</option><option>NFL</option><option>NHL</option>');
const plDesk = tipsDeskBody("probalab");
assert.ok(!/EPL|Championship|Tennis/.test(plDesk.match(/<select id="fSport">[\s\S]*?<\/select>/)[0]), "ProbaLab sport filter: NBA, NFL, NHL only");
assert.equal(tipsDeskBody("john"), plDesk, "18 Dec 2026: the desk body is always the ProbaLab desk");
const app = read("members-tips-app.js");
assert.match(app, /const sports = \["NBA", "NFL", "NHL"\];/);
assert.match(app, /const summarySports = new Set\(sports\);/);
assert.equal((app.match(/const sports =/g) || []).length, 1, "one sports list");

// ---------------------------------------------------------------- C. unpriced line + headline == summary.units
assert.equal(M.unpricedLine(3), "3 games with no bookmaker price on file are left out of the units.");
assert.equal(M.unpricedLine(1), "1 game with no bookmaker price on file is left out of the units.");
assert.equal(M.unpricedLine(0), "");
assert.equal(M.unpricedLine(undefined), "");
assert.match(app, /unpricedHtml\(tipsterData\)/);
assert.match(app, /unpriced: Array\.isArray\(p\.unpriced\) \? p\.unpriced : \[\]/);
// headline (all sports, all colours, no dates) sums the results rows only; unpriced rows are not in results
const snap = {
  summary: { units: 0.39, unpriced: { count: 1, wins: 1, losses: 0 } },
  results: [
    { game: "A @ B", selection: "B", sport: "NBA", light: "GREEN", win_pct: 0.7, units: 1, result: "W", price_taken: 1.62, pnl_units: 0.62, kickoff_utc: "2026-12-10T00:00:00Z" },
    { game: "C @ D", selection: "C", sport: "NHL", light: "GREEN", win_pct: 0.66, units: 1, result: "L", price_taken: 1.55, pnl_units: -1, kickoff_utc: "2026-12-11T00:00:00Z" },
    { game: "E @ F", selection: "F", sport: "NFL", light: "GREEN", win_pct: 0.68, units: 1, result: "W", price_taken: 1.77, pnl_units: 0.77, kickoff_utc: "2026-12-12T00:00:00Z" },
  ],
  unpriced: [{ game: "G @ H", selection: "H", sport: "NBA", result: "W" }],
};
const rows = M.deskRows("probalab", snap.results, { colours: M.colours, sports: ["NBA", "NFL", "NHL"], allSports: true });
assert.equal(M.stats(rows).units.toFixed(2), snap.summary.units.toFixed(2), "headline units == payload.summary.units");

// ---------------------------------------------------------------- D. everyone (owner included) reads only 'probalab'
const OTHER_IDS = ["latest", "sniper", "nfl-totals", "nfl-weather", "nba-price-gap", "nhl-value"];
const lobbyLoad = lobby.slice(lobby.indexOf("async function loadSnapshot()"), lobby.indexOf("function show(mode)"));
assert.match(lobbyLoad, /\.eq\("id", "probalab"\)/, "lobby reads probalab");
assert.equal((lobby.match(/from\("tips_page_snapshot"\)/g) || []).length, 1, "lobby: one snapshot read");
for (const id of OTHER_IDS) assert.ok(!lobby.includes(`"${id}"`), `lobby must not read ${id}`);
assert.ok(!/\/data\/tipsters\/|hiddenFetch|if \(isOwner\) \{/.test(lobby), "lobby: no owner-only fetches or cards");
assert.equal((app.match(/from\("tips_page_snapshot"\)/g) || []).length, 1, "desk: one snapshot read (loadIsolatedBlock)");
const deskLoad = app.slice(app.indexOf("async function loadTips()"), app.indexOf("function setAuthed("));
assert.match(deskLoad, /await loadInjuries\(\);\s*tipsterData = await loadIsolatedBlock\("probalab"\);/, "desk: everyone reads probalab only");
for (const id of OTHER_IDS) assert.ok(!app.includes(`"${id}"`) && !app.includes(`'${id}'`), `desk must not reference ${id}`);
assert.ok(!/bindJohnDocument|JohnMultis|john_multis|wireJohnMultis|\/data\/tipsters\//.test(app), "desk: no John document, multis or static files");
assert.match(app, /if \(tipsterId !== "probalab"\) \{ location\.replace\("\/members"\); return; \}/, "desk: any other id goes to /members");
// no price rule, minimum price or bookmaker names on the ProbaLab desk
assert.ok(!/QUALIFIES|min_price|UNDER_MIN|rule_flags/.test(app), "no price rule on the desk");
assert.ok(!/sportsbet|ladbrokes|pointsbet|\bneds\b|bet365|unibet|pinnacle|betfair|bookie|Sniper/i.test(app), "no bookmaker names or retired desk text in the desk app");

// ---------------------------------------------------------------- F. rounding: 64.9% shows 64% (Orange), 65.0% shows 65% (Green)
assert.equal(LT.chanceText(0.649), "64%");
assert.equal(LT.gameLight("nba", 0.649), "ORANGE");
assert.equal(LT.chanceText(0.65), "65%");
assert.equal(LT.gameLight("nba", 0.65), "GREEN");
assert.equal(LT.chanceText(0.5499), "54%");
assert.equal(LT.gameLight("nhl", 0.5499), "RED");
const orangeCard = matchupCard({ sport: "nba", id: "1", away: { code: "AAA", name: "Away" }, home: { code: "BBB", name: "Home" }, pick: "home", p: 0.649, light: "ORANGE" });
assert.ok(/64<small>%<\/small>/.test(orangeCard) && !/65<small>%|65%/.test(orangeCard), "card: 0.649 renders 64%");
assert.match(P.cardHtml(P.rowFromCard((k) => ({ sport: "nba", p: "0.6490", light: "ORANGE", away: "Away", home: "Home", pick: "Home" }[k] ?? ""))), /64%/);
for (const f of ["phone.js", "index.html", "functions/_shared/sport-hubs.js"]) {
  assert.ok(!/Math\.round\(Number\(g\.(chance|pick_p)\) \* 100\)/.test(read(f)), `${f}: pick chances use chanceText (rounded down)`);
}

// ---------------------------------------------------------------- G. injury pills
const NOTES = [
  "⚠️ Key players uncertain: LeBron James (Out), Austin Reaves (Questionable). Light not changed by this.",
  "⚠️ Key players uncertain: Joel Embiid (Questionable), Tyrese Maxey (Day-to-day). Light not changed by this.",
  "Key players uncertain: Jalen Hurts (Out). Light not changed by this.",
  "Barnes, Quickley and Murray-Boyles are uncertain (GTD).",
  "Barnes is out.",
  "Something odd happened.",
  "",
];
for (const n of NOTES) assert.deepEqual(P.injuryPills(n), srvPills(n), `browser and server agree: ${n}`);
assert.deepEqual(injuryPillTexts(NOTES[0]).map((x) => x.level), ["out", "questionable"], "both, red first");
assert.equal(injuryPillTexts(NOTES[0])[0].text, "Key players ruled out: LeBron James. Fair price may not be valid until refreshed.");
assert.deepEqual(injuryPillTexts(NOTES[1]).map((x) => x.level), ["questionable"]);
assert.equal(injuryPillTexts(NOTES[1])[0].text, "Key players questionable. Fair price pending final lineup.");
assert.deepEqual(injuryPillTexts(NOTES[2]).map((x) => x.level), ["out"], "enrichment header 'uncertain' alone is not amber");
assert.deepEqual(injuryPillTexts(NOTES[3]).map((x) => x.level), ["questionable"]);
assert.deepEqual(injuryPillTexts(NOTES[4]).map((x) => x.level), ["out"]);
assert.deepEqual(injuryPillTexts(NOTES[5]).map((x) => x.level), ["questionable"], "unreadable note still warns");
assert.deepEqual(injuryPillTexts(""), []);
assert.equal(P.injuryPillsHtml(NOTES[0]), injuryPillsHtml(NOTES[0]));
for (const x of [...injuryPillTexts(NOTES[0]), ...injuryPillTexts(NOTES[1])]) for (const re of BANNED.slice(1)) assert.ok(!re.test(x.text), `pill copy: ${re}`);

const base = { sport: "nba", id: "9", away: { code: "AAA", name: "Away" }, home: { code: "BBB", name: "Home" }, pick: "home", p: 0.66, light: "GREEN" };
const amber = matchupCard({ ...base, injury: NOTES[1] });
assert.match(amber, /<p class="mc-ipill mc-ipill-questionable" role="note">Key players questionable\. Fair price pending final lineup\.<\/p>/);
assert.ok(/66<small>%<\/small>/.test(amber) && /<span class="mc-pk">Fair<\/span> <b>1\.52<\/b>/.test(amber), "amber card keeps the % and fair price");
assert.ok(amber.indexOf("mc-price") < amber.indexOf("mc-ipill"), "pill sits under the price strip");
const red = matchupCard({ ...base, injury: NOTES[0] });
assert.ok(red.indexOf("mc-ipill-out") > 0 && red.indexOf("mc-ipill-out") < red.indexOf("mc-ipill-questionable"), "red pill first");
assert.ok(/66<small>%<\/small>/.test(red), "red card keeps the %");
assert.ok(!/mc-ipill/.test(matchupCard(base)), "no injury, no pill");
assert.ok(!/mc-ipill/.test(matchupCard({ ...base, injury: NOTES[0], result: { won: true, away: 1, home: 2 } })), "finished games: no pill");

const g = { sport: "nba", game_id: "401", away: "AAA", home: "BBB", away_name: "Away", home_name: "Home", pick: "BBB", pick_name: "Home", pick_p: 0.649, light: "ORANGE",
  start_utc: "2026-12-20T00:00:00Z", status: "pre", path: "/nba/x", injury_warning: true, injury_note: NOTES[0] };
const prev = renderGame(g, [g], {}).toString();
const body = typeof prev === "string" ? prev : await prev.text?.();
assert.match(body, /<dt>Chance<\/dt><dd>64%<\/dd>/, "preview keeps the % (64.9% shows 64%)");
assert.match(body, /inj-pill inj-pill-out/);
assert.match(body, /inj-pill inj-pill-questionable/);
const phone = read("phone.js");
assert.match(phone, /served\.forEach\(function \(el\) \{ pillBox\.appendChild\(el\); \}\)/, "phone hero moves the preview pills under Fair price");
assert.match(phone, /injury: g\.injury \|\| g\.injuryFull \|\| g\.injuryText \|\| ""/, "Today board carries the note into the match view");

// ---------------------------------------------------------------- E. migration file
const sql = read("supabase/migrations/20261214_tips_snapshot_members_probalab_only.sql");
assert.match(sql, /using \(public\.is_tips_member\(\) and \(public\.is_tips_owner\(\) or id = 'probalab'\)\);/);
assert.match(sql, /^begin;[\s\S]*^commit;/m);

console.log("probalab-real-odds.test.mjs ok");

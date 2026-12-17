// 18 Dec 2026: ProbaLab Members is the only desk on /members and /members/tips/* for everyone, owner included.
// The retired desks (john, sniper, nfl-weather / nfl-totals, nba-price-gap, nhl-value) 301 to /members, and their
// static JSON files 404 for everyone. Supabase snapshot rows are untouched (RLS lets members read only 'probalab').
import {
  MEMBER_DESKS, OWNER_ONLY_DESKS, RETIRED_DESKS, HIDDEN_SNAPSHOT_FILES, isRetiredDesk, canonicalDeskId, isKnownDesk, isMemberDesk,
  isOwnerOnlyDesk, isHiddenSnapshotFile, isOwnerEmail, isOwnerAccount, canViewDesk, desksFor,
} from "../functions/_shared/members-desks.js";

function assert(cond, msg) { if (!cond) throw new Error(msg); }
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const RETIRED_SLUGS = ["john", "sniper", "nfl-weather", "nfl-totals", "nba-price-gap", "nhl-value"];

assert(same(MEMBER_DESKS, ["probalab"]), "MEMBER_DESKS is [probalab]");
assert(same(OWNER_ONLY_DESKS, []), "OWNER_ONLY_DESKS is empty");
assert(same(RETIRED_DESKS, ["john", "sniper", "nfl-weather", "nhl-value", "nba-price-gap"]), "every other desk is retired");
assert(canonicalDeskId("nfl-totals") === "nfl-weather", "nfl-totals aliases nfl-weather");
assert(isMemberDesk("probalab") && canViewDesk("probalab", false) && canViewDesk("probalab", true), "ProbaLab Members for members and owner");
for (const id of RETIRED_SLUGS) {
  assert(!canViewDesk(id, false) && !canViewDesk(id, true), `${id}: nobody can view it, owner included`);
  assert(isRetiredDesk(id) && isKnownDesk(id) && !isMemberDesk(id) && !isOwnerOnlyDesk(id), `${id}: retired`);
}
assert(!isKnownDesk("edgebot") && !isKnownDesk(""), "unknown desks");
assert(same(desksFor(true), ["probalab"]) && same(desksFor(false), ["probalab"]), "desksFor is [probalab] for everyone");
assert(same(HIDDEN_SNAPSHOT_FILES, ["nhl-value.json", "nba-price-gap.json", "nfl-weather.json", "sniper.json"]), "retired static files");
assert(isHiddenSnapshotFile("sniper.json") && isHiddenSnapshotFile("data/nba-price-gap.json") && !isHiddenSnapshotFile("probalab.json"), "only probalab.json is served");
assert(isOwnerEmail("jwcobley@gmail.com") && isOwnerEmail("  JwCobley@Gmail.com "), "owner email");
assert(!isOwnerEmail("member@example.com"), "other emails are not owner by default");
assert(isOwnerAccount("someone@example.com", "owner") && isOwnerAccount("a@b.com", "admin"), "owner/admin role");
assert(!isOwnerAccount("someone@example.com", "member"), "member role is not owner");
console.log("members-desks: ok");

// Routes: retired desks 301 to /members for everyone (no owner branch); the ProbaLab desk serves; unknown slugs 404.
const { onRequestGet: tipsRoute } = await import("../functions/members/tips/[[path]].js");
const ownerCookie = { headers: { cookie: "pl_owner_session=anything" } };
for (const id of RETIRED_SLUGS) {
  for (const init of [{}, ownerCookie]) {
    const r = await tipsRoute({ params: { path: [id] }, request: new Request(`https://x.test/members/tips/${id}`, init), env: {} });
    assert(r.status === 301 && r.headers.get("location") === "https://x.test/members", `${id} -> 301 /members`);
  }
}
const unknown = await tipsRoute({ params: { path: ["edgebot"] }, request: new Request("https://x.test/members/tips/edgebot") });
assert(unknown.status === 404, "unknown slug -> 404");
const bare = await tipsRoute({ params: { path: [] }, request: new Request("https://x.test/members/tips") });
assert(bare.status === 302 && bare.headers.get("location") === "https://x.test/members/tips/probalab", "/members/tips -> the ProbaLab desk");
const q = await tipsRoute({ params: { path: [] }, request: new Request("https://x.test/members/tips?tipster=sniper") });
assert(q.headers.get("location") === "https://x.test/members", "?tipster=sniper -> /members");
const pl = await tipsRoute({ params: { path: [] }, request: new Request("https://x.test/members/tips?tipster=probalab") });
assert(pl.headers.get("location") === "https://x.test/members/tips/probalab", "?tipster=probalab -> its desk");
const plDesk = await tipsRoute({ params: { path: ["probalab"] }, request: new Request("https://x.test/members/tips/probalab") });
const deskHtml = await plDesk.text();
assert(plDesk.status === 200 && deskHtml.includes("ProbaLab Members"), "ProbaLab Members desk serves");
const sel = deskHtml.match(/<select id="fSport">([\s\S]*?)<\/select>/)[1];
assert(sel === '<option value="">All</option><option>NBA</option><option>NFL</option><option>NHL</option>', "NBA/NFL/NHL only");
const desk = deskHtml.slice(deskHtml.indexOf('<div class="tips-app"'));
assert(!/sportsbet|ladbrokes|pointsbet|\bneds\b|bet365|unibet|pinnacle|betfair|bookie|#john|multiForm|members-john-multis/i.test(desk), "no bookmaker names, #john or multi form on the ProbaLab desk");

// Retired static JSON: 404 for everyone, owner included; probalab.json still served
const { onRequestGet: dataRoute } = await import("../functions/data/tipsters/[[path]].js");
const ASSETS = { fetch: async (u) => new Response(`{"file":"${new URL(u).pathname}"}`, { status: 200 }) };
for (const f of ["sniper.json", "nhl-value.json", "nba-price-gap.json", "nfl-weather.json"]) {
  const r = await dataRoute({ params: { path: [f] }, request: new Request(`https://x.test/data/tipsters/${f}`, ownerCookie), env: { ASSETS } });
  assert(r.status === 404, `${f} -> 404 (owner included)`);
}
const plJson = await dataRoute({ params: { path: ["probalab.json"] }, request: new Request("https://x.test/data/tipsters/probalab.json"), env: { ASSETS } });
assert(plJson.status === 200, "probalab.json served");

const { readFileSync } = await import("node:fs");
const redirects = readFileSync(new URL("../_redirects", import.meta.url), "utf8");
assert(/^\/desks\/\* \/members 301$/m.test(redirects) && /^\/desks \/members 301$/m.test(redirects), "/desks/* -> /members");
console.log("members-desks retired-desk redirects: ok");

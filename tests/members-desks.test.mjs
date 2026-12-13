import {
  MEMBER_DESKS, OWNER_ONLY_DESKS, RETIRED_DESKS, isRetiredDesk, canonicalDeskId, isKnownDesk, isMemberDesk,
  isOwnerOnlyDesk, isHiddenSnapshotFile, isOwnerEmail, isOwnerAccount, canViewDesk, desksFor,
} from "../functions/_shared/members-desks.js";

function assert(cond, msg) { if (!cond) throw new Error(msg); }

assert(canonicalDeskId("nfl-totals") === "nfl-weather", "nfl-totals aliases nfl-weather");
assert(isKnownDesk("john") && isKnownDesk("NHL-Value") && isKnownDesk("nfl-totals"), "known desks");
assert(!isKnownDesk("edgebot") && !isKnownDesk(""), "unknown desks");
// 13 Dec 2026: one members system. ProbaLab Members is the only member desk; the other three are retired to owner-only.
assert(isMemberDesk("probalab") && !isMemberDesk("sniper") && !isMemberDesk("john"), "member desks");
assert(!isMemberDesk("nfl-totals") && isOwnerOnlyDesk("nfl-totals") && isRetiredDesk("nfl-totals"), "NFL Totals is retired");
assert(JSON.stringify(RETIRED_DESKS) === JSON.stringify(["john", "sniper", "nfl-weather"]) && isRetiredDesk("john") && !isRetiredDesk("nhl-value") && !isRetiredDesk("probalab"), "retired desks");
assert(!isMemberDesk("nhl-value") && !isMemberDesk("nba-price-gap"), "paper desks are not member-visible");
assert(isOwnerOnlyDesk("nhl-value") && isOwnerOnlyDesk("nba-price-gap"), "owner-only desks");
assert(isHiddenSnapshotFile("nhl-value.json") && isHiddenSnapshotFile("data/nba-price-gap.json"), "hidden snapshots");
assert(!isHiddenSnapshotFile("probalab.json") && !isHiddenSnapshotFile("sniper.json"), "member snapshots stay public");
assert(isOwnerEmail("jwcobley@gmail.com") && isOwnerEmail("  JwCobley@Gmail.com "), "owner email");
assert(!isOwnerEmail("member@example.com"), "other emails are not owner by default");
assert(isOwnerAccount("someone@example.com", "owner") && isOwnerAccount("a@b.com", "admin"), "owner/admin role");
assert(!isOwnerAccount("someone@example.com", "member"), "member role is not owner");
assert(canViewDesk("probalab", false) && !canViewDesk("john", false) && !canViewDesk("sniper", false) && !canViewDesk("nfl-totals", false), "members see ProbaLab Members only");
assert(canViewDesk("john", true) && canViewDesk("sniper", true), "owner keeps the retired desks");
assert(!canViewDesk("nhl-value", false) && !canViewDesk("nba-price-gap", false), "members cannot view hidden desks");
assert(canViewDesk("nhl-value", true) && canViewDesk("nfl-totals", true), "owner can view every desk");
assert(JSON.stringify(desksFor(false)) === JSON.stringify(MEMBER_DESKS), "member desk list");
assert(desksFor(true).length === MEMBER_DESKS.length + OWNER_ONLY_DESKS.length, "owner sees all desks");
assert(MEMBER_DESKS.length === 1 && OWNER_ONLY_DESKS.length === 5, "one visible, five owner-only");
assert(isHiddenSnapshotFile("nfl-weather.json"), "the static NFL Totals fallback file stays owner-only (members read the RLS row)");
console.log("members-desks: ok");

// 13 Dec 2026: old desk links redirect to /members for anyone but the owner (zero broken links).
const { onRequestGet: tipsRoute } = await import("../functions/members/tips/[[path]].js");
for (const id of ["john", "sniper", "nfl-weather", "nfl-totals"]) {
  const r = await tipsRoute({ params: { path: [id] }, request: new Request(`https://x.test/members/tips/${id}`) });
  assert(r.status === 301 && r.headers.get("location") === "https://x.test/members", `${id} -> 301 /members`);
}
const q = await tipsRoute({ params: { path: [] }, request: new Request("https://x.test/members/tips?tipster=sniper") });
assert(q.headers.get("location") === "https://x.test/members", "?tipster=sniper -> /members");
const pl = await tipsRoute({ params: { path: [] }, request: new Request("https://x.test/members/tips?tipster=probalab") });
assert(pl.headers.get("location") === "https://x.test/members/tips/probalab", "?tipster=probalab -> its desk");
const plDesk = await tipsRoute({ params: { path: ["probalab"] }, request: new Request("https://x.test/members/tips/probalab") });
assert(plDesk.status === 200 && (await plDesk.text()).includes("ProbaLab Members"), "ProbaLab Members desk serves");
const { readFileSync } = await import("node:fs");
const redirects = readFileSync(new URL("../_redirects", import.meta.url), "utf8");
assert(/^\/desks\/\* \/members 301$/m.test(redirects) && /^\/desks \/members 301$/m.test(redirects), "/desks/* -> /members");
console.log("members-desks retired-desk redirects: ok");

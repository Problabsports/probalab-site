// feat/whop-members-checkout (29 Nov 2026): Whop Founding Pass CTA on /members, magic-link sign-in for Whop buyers,
// the home-page Live Member Desks strip after the free board is unlocked, and inactive allowlist rows treated as non-members.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { onRequestGet as membersGet } from "../functions/members/index.js";
import { WHOP_FOUNDING_URL, WHOP_FOUNDING_LABEL } from "../functions/_shared/membership.js";
import { verifyMember } from "../functions/_shared/member-session.js";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const WHOP = "https://whop.com/probalab-sports/probalab-all-access-founding-pass";

// ---------------------------------------------------------------- /members logged-out view
assert.equal(WHOP_FOUNDING_URL, WHOP);
assert.equal(WHOP_FOUNDING_LABEL, "Join Founding Pass — $29/mo (10 Spots)");
const page = await (await membersGet()).text();
const pub = page.slice(page.indexOf('id="publicPane"'));
assert.ok(pub.includes(`href="${WHOP}"`) && pub.includes(WHOP_FOUNDING_LABEL), "primary Whop CTA in the logged-out view");
assert.ok(pub.indexOf('id="foundingPass"') < pub.indexOf('id="memberSignIn"'), "CTA card sits above the sign-in form");
// 13 Dec 2026: one members system. The pass unlocks ProbaLab Members (The ProbaLab System), not four desks.
assert.match(pub, /Unlocks <b>ProbaLab Members<\/b>: every ProbaLab System pick across NBA, NFL &amp; NHL before game time, its full settled record, and Discord pick &amp; result alerts\./);
assert.match(pub, /Founding Pass: US\$29\/mo, 10 spots/);
assert.ok(!/John's Tips|Closing Line Sniper|NFL Totals|tipster desks|3 core desks/.test(pub), "no retired desks in the logged-out view");
// copy matches the live pipelines: Sniper backs (no lays), no blanket 60s-alert promise, no all-4-desks claim
assert.ok(!/Sniper Lays|60s Discord|all 4 desks|4 staked/i.test(page), "no outdated Founding Pass claims on /members");
assert.match(pub, /rel="noopener noreferrer"/);
const note = "Already joined on Whop?</b> Sign in below with the exact email you used at checkout.";
assert.ok(pub.includes(note), "Whop sign-in note");
assert.ok(pub.indexOf(note) < pub.indexOf('id="memberEmail"'), "the note is right above the login input");
assert.ok(pub.includes('id="pwSetupForm"') && pub.includes("Joined on Whop or forgot password?") && pub.includes("Send password setup link"));
assert.ok(pub.indexOf('id="memberLoginForm"') < pub.indexOf('id="pwSetupForm"'), "setup link sits under the sign-in form");
assert.ok(pub.includes('id="memberPassword"'), "password sign-in unchanged");
// only the Whop Founding Pass is offered: no Stripe price lines, no /join links, no offer-swap script
assert.ok(!/US\$24|US\$240|US\$39|data-offer-line|membership-offer|href="\/join"/.test(page), "no Stripe offer on /members");
assert.match(pub, /<section class="panel" id="probalabSystem">[\s\S]*The ProbaLab System[\s\S]*units and ROI live here/, "single system panel");
assert.ok((page.match(new RegExp(WHOP.replace(/[.\/]/g, "\\$&"), "g")) || []).length >= 3, "every join CTA points at Whop");
// lobby: members see one ProbaLab Members card; John's Tips, Sniper and NFL Totals are owner-only private cards
const lobbySrc = read("members-lobby.js");
const ownerBlock = lobbySrc.indexOf("if (isOwner) {");
assert.ok(lobbySrc.indexOf('name: "ProbaLab Members"') > 0 && lobbySrc.indexOf('name: "ProbaLab Members"') < ownerBlock, "ProbaLab Members card for every member");
for (const id of ["john", "sniper", "nfl-weather"]) assert.ok(lobbySrc.indexOf(`id: "${id}"`) > ownerBlock, `${id} card is owner-only`);
// lobby + desk copy matches the live pipelines
assert.match(lobbySrc, /id: "nfl-weather", name: "NFL Totals", focus: "NFL totals · Unders only · early sample"/);
const modelSrc = read("members-tips-model.js");
for (const [f, src] of [["members-lobby.js", lobbySrc], ["members-tips-model.js", modelSrc]]) {
  assert.ok(!/green and super|crosshair|mostly unders/i.test(src), `${f}: no outdated desk wording`);
  assert.match(src, /Flat 1u head-to-head value backs: 65%\+ model chance in NBA, NFL & NHL, with at least a 3-point model edge\./, `${f}: Sniper described as h2h value backs`);
  assert.ok(!/55%\+ in EPL/.test(src), `${f}: Sniper copy is NBA/NFL/NHL only`);
  // 18 Dec 2026: the ProbaLab card and desk are graded at real bookmaker odds (tests/probalab-real-odds.test.mjs)
  assert.match(src, /Qualified ProbaLab picks across NBA, NFL, and NHL, graded at real Australian bookmaker odds\./, `${f}: ProbaLab real-odds pitch`);
}
assert.match(read("functions/_shared/members-tips-desk.js"), /safe === "nfl-weather" \|\| safe === "nfl-totals" \? ' <span class="badge taken">Beta<\/span>'/, "desk header Beta badge");
assert.match(read("members-tips-app.js"), /tipsterId === "nfl-weather"\) \{[\s\S]{0,120}b\.textContent = "Beta"/, "desk app keeps the Beta badge on re-render");

// lobby: password sign-in unchanged; setup link goes through /api/password-setup; inactive rows are not members
const lobby = read("members-lobby.js");
assert.match(lobby, /signInWithPassword\(/, "password sign-in still there");
assert.match(lobby, /fetch\("\/api\/password-setup"/);
assert.ok(!/signInWithOtp/.test(lobby), "no Supabase OTP mail (all member mail goes through Resend)");
for (const f of ["members-lobby.js", "members-tips-app.js"]) {
  assert.match(read(f), /select\("role, active"\)[\s\S]{0,80}if \(!allow \|\| allow\.active === false\) return false;/, f);
}

// server-side members check (verifyMember): an inactive row is not a member
let rows = [];
globalThis.fetch = async (url) => {
  const j = (b) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });
  if (String(url).includes("/auth/v1/user")) return j({ email: "buyer@example.com" });
  if (String(url).includes("/rest/v1/member_allowlist")) return j(rows);
  return j({});
};
const req = new Request("https://probalabsports.com/api/x", { headers: { authorization: "Bearer t" } });
rows = [{ role: "member", active: true }];
assert.equal((await verifyMember(req))?.role, "member");
rows = [{ role: "member", active: false }];
assert.equal(await verifyMember(req), null, "ended Whop membership");
rows = [{ role: "member" }];
assert.equal((await verifyMember(req))?.role, "member", "rows without the field still count");

// ---------------------------------------------------------------- home-page Live Member Desks strip
const fb = read("free-board.js");
assert.ok(fb.includes(`var WHOP_FOUNDING_URL = "${WHOP}"`), "same Whop URL as membership.js");
function load({ path = "/", storage = {}, summary = null } = {}) {
  const ls = { ...storage };
  const localStorage = {
    getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); },
    key: (i) => Object.keys(ls)[i] ?? null, get length() { return Object.keys(ls).length; },
  };
  const noop = () => {};
  const stats = {};
  const el = (tag) => {
    const e = { tagName: String(tag || "div").toUpperCase(), attrs: {}, setAttribute(k, v) { e.attrs[k] = v; }, getAttribute: (k) => e.attrs[k] ?? null,
      appendChild: noop, addEventListener: noop, remove() { e.removed = true; }, replaceWith(n) { e.replacedBy = n; },
      classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, style: {}, set innerHTML(v) { e.html = v; }, get innerHTML() { return e.html; },
      querySelector: () => ({ addEventListener: (_t, fn) => { e.onX = fn; } }),
      querySelectorAll: (s) => (s === "[data-desk-stat]" ? [...(e.html || "").matchAll(/data-desk-stat="([^"]+)"/g)].map(([, id]) => ({ getAttribute: () => id, set innerHTML(v) { stats[id] = v; } })) : []) };
    return e;
  };
  const signup = el("section"); signup.attrs["data-home-signup"] = "home-top-pick";
  const fetched = [];
  const document = {
    readyState: "complete", head: el(), body: el(), documentElement: el(),
    createElement: el, addEventListener: noop, getElementById: () => null,
    querySelectorAll: (s) => (s.includes(".home-signup") && !signup.replacedBy && !signup.removed ? [signup] : []),
  };
  const window = { localStorage, addEventListener: noop };
  const fetch = async (u) => { fetched.push(u); return u === "/data/desks-summary.json"
    ? (summary ? { ok: true, json: async () => summary } : { ok: false, status: 404, json: async () => ({}) })
    : { ok: true, json: async () => ({ ok: true }) }; };
  vm.runInNewContext(fb, { window, document, location: { pathname: path }, MutationObserver: class { observe() {} disconnect() {} }, setTimeout, Promise, fetch });
  return { gate: window.PLGate, ls, signup, strip: signup.replacedBy, fetched, stats };
}
assert.equal(load().strip, undefined, "sign-up card stays until the free board is unlocked");
const on = load({ storage: { pl_free_unlocked: "1" } });
assert.ok(on.strip && on.strip.id === "plDesks", "unlocked on /: the sign-up card is swapped for the desks strip");
assert.match(on.strip.html, /Free board unlocked · ProbaLab Members/);
assert.ok(on.strip.html.includes("The ProbaLab System") && on.strip.html.includes('data-desk-stat="probalab"'), "one system on the strip");
for (const n of ["John's Tips", "Closing Line Sniper", "NFL Totals", "All 4 desks"]) assert.ok(!on.strip.html.includes(n), `no ${n}`);
assert.ok(!/Sniper Lays|60s/.test(on.strip.html), "no lays or blanket 60s alerts on the home strip");
assert.ok(on.strip.html.includes(`href="${WHOP}"`) && on.strip.html.includes('href="/members"'), "Whop CTA + /members link");
assert.ok(on.strip.html.includes("Join Founding Pass — $29/mo"));
assert.match(on.strip.html, /No guaranteed winners\. 18\+\./);
on.strip.onX();
assert.equal(on.ls.pl_bridge_dismissed, "1", "dismiss is remembered (same key as the old bridge)");
const dis = load({ storage: { pl_free_unlocked: "1", pl_bridge_dismissed: "1" } });
assert.ok(dis.signup.removed && !dis.strip, "dismissed: neither the strip nor the sign-up card");
assert.equal(load({ path: "/today", storage: { pl_free_unlocked: "1" } }).strip, undefined, "home page only");
const mem = load({ storage: { "sb-zwdpsereqicvzbtfrrnd-auth-token": '{"access_token":"x"}' } });
assert.ok(mem.signup.removed && !mem.strip, "signed-in members: no sign-up card and no strip");
const fresh = load();
fresh.gate.unlock();
assert.ok(fresh.signup.replacedBy && fresh.signup.replacedBy.id === "plDesks", "appears right after an unlock on /");

// numbers: only from the static CDN file, never Supabase; stale or missing file = names only
const stripCode = fb.slice(fb.indexOf("Live Member Desks strip (home page only)"), fb.indexOf("function start()")).replace(/^\s*\/\/.*$/gm, "");
assert.ok(!/supabase|\/rest\/v1|tips_page_snapshot|\/api\//i.test(stripCode), "desks strip code makes no Supabase or API call");
const live = load({ storage: { pl_free_unlocked: "1" }, summary: { generated_at: new Date().toISOString(), desks: [{ id: "probalab", open: 25, w: 146, l: 52, units: 0.05, roi_pct: 0.03 }, { id: "sniper", open: 1, w: 6, l: 1, units: -3.8 }] } });
await new Promise((r) => setTimeout(r, 10));
assert.deepEqual(live.fetched, ["/data/desks-summary.json"], "one static file fetch");
assert.equal(live.stats.probalab, '25 open · 146–52 · <span class="pos">+0.1u</span> · <span class="pos">ROI +0.0%</span>');
assert.equal(live.stats.sniper, undefined, "retired desks are not on the strip");
assert.equal(live.gate.deskStatHtml({ open: 32, w: 101, l: 29, units: 12.69, roi_pct: 9.8 }), '32 open · 101–29 · <span class="pos">+12.7u</span> · <span class="pos">ROI +9.8%</span>');
const stale = load({ storage: { pl_free_unlocked: "1" }, summary: { generated_at: "2026-01-01T00:00:00Z", desks: [{ id: "probalab", open: 5, w: 1, l: 1, units: 1 }] } });
await new Promise((r) => setTimeout(r, 10));
assert.equal(stale.stats.probalab, undefined, "older than 48 h: names only");
const missing = load({ storage: { pl_free_unlocked: "1" } });
await new Promise((r) => setTimeout(r, 10));
assert.deepEqual(missing.stats, {}, "missing file: names only");
assert.equal(live.gate.deskStatHtml({ open: 0, w: 0, l: 0, units: 0 }), "", "nothing settled, nothing open: empty");
const summaryFile = JSON.parse(read("data/desks-summary.json"));
assert.ok(summaryFile.desks.every((d) => Object.keys(d).every((k) => ["id", "name", "open", "w", "l", "units", "roi_pct", "updated"].includes(k))), "public file holds aggregates only");
console.log("whop-checkout.test.mjs ok");

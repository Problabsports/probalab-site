// feat/whop-members-checkout (29 Nov 2026): Whop Founding Pass CTA on /members, magic-link sign-in for Whop buyers,
// the home-page upgrade bridge after the free board is unlocked, and inactive allowlist rows treated as non-members.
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
assert.match(pub, /Unlocks 3 core desks \(<b>ProbaLab<\/b>, <b>John's Desk<\/b> &amp; <b>Sniper<\/b>\) \+ <b>NFL Totals \(Beta\)<\/b>, with Discord pick &amp; result alerts\./);
// copy matches the live pipelines: Sniper backs (no lays), no blanket 60s-alert promise, no all-4-desks claim
assert.ok(!/Sniper Lays|60s Discord|all 4 desks|4 staked/i.test(page), "no outdated Founding Pass claims on /members");
assert.match(pub, /data-tipster-info="nfl-weather"[^>]*><b>NFL Totals<\/b><\/button> <span class="badge taken">Beta<\/span> — NFL game totals\. Unders only · early sample\./, "NFL Totals beta in the desk list");
assert.match(pub, /rel="noopener noreferrer"/);
const note = "Already joined on Whop?</b> Sign in below with the exact email you used at checkout.";
assert.ok(pub.includes(note), "Whop sign-in note");
assert.ok(pub.indexOf(note) < pub.indexOf('id="memberEmail"'), "the note is right above the login input");
assert.ok(pub.includes('id="pwSetupForm"') && pub.includes("Joined on Whop or forgot password?") && pub.includes("Send password setup link"));
assert.ok(pub.indexOf('id="memberLoginForm"') < pub.indexOf('id="pwSetupForm"'), "setup link sits under the sign-in form");
assert.ok(pub.includes('id="memberPassword"'), "password sign-in unchanged");
// only the Whop Founding Pass is offered: no Stripe price lines, no /join links, no offer-swap script
assert.ok(!/US\$24|US\$240|US\$39|data-offer-line|membership-offer|href="\/join"/.test(page), "no Stripe offer on /members");
assert.ok((page.match(new RegExp(WHOP.replace(/[.\/]/g, "\\$&"), "g")) || []).length >= 3, "every join CTA points at Whop");
assert.match(pub, /data-tipster-info="nfl-weather"[^>]*><b>NFL Totals<\/b>/, "NFL Totals listed with the member desks");
// lobby: the NFL Totals card and its snapshot load are for every member, not inside the owner block
const lobbySrc = read("members-lobby.js");
const ownerBlock = lobbySrc.indexOf('name: "NBA Price Gap"'); // first owner-only card
assert.ok(lobbySrc.indexOf('id: "nfl-weather"') > 0 && lobbySrc.indexOf('id: "nfl-weather"') < ownerBlock, "NFL Totals card before the owner-only cards");
assert.ok(!/Private — members cannot see this desk\. Flat 1u\./.test(lobbySrc), "no 'private' footnote on NFL Totals");
assert.ok(lobbySrc.indexOf('for (const snapId of ["nfl-totals", "nfl-weather"])') < lobbySrc.search(/if \(isOwner\) \{\s+const hiddenFetch/), "NFL Totals snapshot loads for members");
// lobby + desk copy matches the live pipelines
const nflCard = lobbySrc.slice(lobbySrc.indexOf('id: "nfl-weather"'), ownerBlock);
assert.match(nflCard, /focus: "NFL totals · Unders only · early sample"/);
assert.match(nflCard, /badge: "Beta"/, "NFL Totals card carries the Beta badge");
const modelSrc = read("members-tips-model.js");
for (const [f, src] of [["members-lobby.js", lobbySrc], ["members-tips-model.js", modelSrc]]) {
  assert.ok(!/green and super|crosshair|mostly unders/i.test(src), `${f}: no outdated desk wording`);
  assert.match(src, /Flat 1u head-to-head value backs: 65%\+ model chance in NBA, NFL & NHL, with at least a 3-point model edge\./, `${f}: Sniper described as h2h value backs`);
  assert.ok(!/55%\+ in EPL/.test(src), `${f}: Sniper copy is NBA/NFL/NHL only`);
  assert.match(src, /green and Best value picks/, `${f}: ProbaLab uses Best value`);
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

// ---------------------------------------------------------------- home-page upgrade bridge
const fb = read("free-board.js");
assert.ok(fb.includes(`var WHOP_FOUNDING_URL = "${WHOP}"`), "same Whop URL as membership.js");
function load({ path = "/", storage = {} } = {}) {
  const ls = { ...storage };
  const localStorage = {
    getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); },
    key: (i) => Object.keys(ls)[i] ?? null, get length() { return Object.keys(ls).length; },
  };
  const noop = () => {};
  const inserted = [];
  const el = (tag) => {
    const e = { tagName: String(tag || "div").toUpperCase(), setAttribute: noop, appendChild: noop, addEventListener: noop, remove() { e.removed = true; },
      classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, style: {}, set innerHTML(v) { e.html = v; }, get innerHTML() { return e.html; },
      querySelector: () => ({ addEventListener: (_t, fn) => { e.onX = fn; } }) };
    return e;
  };
  const home = el("section");
  home.parentNode = { insertBefore: (n) => inserted.push(n) };
  const ids = {};
  const document = {
    readyState: "complete", head: el(), body: el(), documentElement: el(),
    createElement: el, querySelectorAll: () => [], addEventListener: noop,
    getElementById: (id) => (id === "view-home" ? home : ids[id] || null),
  };
  const window = { localStorage, addEventListener: noop };
  vm.runInNewContext(fb, { window, document, location: { pathname: path }, MutationObserver: class { observe() {} disconnect() {} }, setTimeout, Promise, fetch: async () => ({ json: async () => ({ ok: true }) }) });
  const bridge = inserted.find((n) => n.id === "plBridge");
  return { gate: window.PLGate, ls, bridge, inserted };
}
assert.equal(load().bridge, undefined, "not before the free board is unlocked");
const on = load({ storage: { pl_free_unlocked: "1" } });
assert.ok(on.bridge, "shown on / once pl_free_unlocked = 1");
assert.match(on.bridge.html, /Free board<\/b>H2H fair odds/);
assert.match(on.bridge.html, /Unlocks 3 core desks \(ProbaLab, John's Desk &amp; Sniper\) \+ NFL Totals \(Beta\), with Discord pick &amp; result alerts\./);
assert.ok(!/Sniper Lays|60s/.test(on.bridge.html), "no lays or blanket 60s alerts on the home bridge");
assert.ok(on.bridge.html.includes(`href="${WHOP}"`) && on.bridge.html.includes('href="/members"'), "Whop CTA + /members link");
assert.match(on.bridge.html, /No guaranteed winners\. 18\+\./);
on.bridge.onX();
assert.equal(on.ls.pl_bridge_dismissed, "1", "dismiss is remembered");
assert.equal(load({ storage: { pl_free_unlocked: "1", pl_bridge_dismissed: "1" } }).bridge, undefined);
assert.equal(load({ path: "/today", storage: { pl_free_unlocked: "1" } }).bridge, undefined, "home page only");
assert.equal(load({ storage: { pl_free_unlocked: "1", "sb-zwdpsereqicvzbtfrrnd-auth-token": '{"access_token":"x"}' } }).bridge, undefined, "never for signed-in members");
const fresh = load();
fresh.gate.unlock();
assert.ok(fresh.inserted.some((n) => n.id === "plBridge"), "appears right after an unlock on /");
assert.match(fb, /main:has\(#view-home\[hidden\]\) \.pl-bridge\{display:none\}/, "hidden on the SPA's other views");
console.log("whop-checkout.test.mjs ok");

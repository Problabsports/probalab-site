// chore/polish-epl-and-whop-billing (30 Nov 2026):
// 1. The ProbaLab desk covers NBA, NFL & NHL only: "EPL" must not come back in its member-facing copy.
// 2. "Manage billing" / cancel links point at Whop (https://whop.com/orders), not the legacy Stripe portal.
// 3. Privacy / Terms / Refunds name Whop as the payment processor, not Stripe.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { onRequestGet as membersGet } from "../functions/members/index.js";
import { onRequestGet as billingGet, WHOP_ORDERS_URL } from "../functions/members/billing.js";
import { onRequestGet as welcomeGet } from "../functions/members/welcome.js";
import { onRequestGet as refundGet } from "../functions/refund.js";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const require = createRequire(import.meta.url);
const WHOP_ORDERS = "https://whop.com/orders";
const WHOP_LINK = `href="${WHOP_ORDERS}" target="_blank" rel="noopener noreferrer"`;
const EPL = /\bEPL\b|Premier League/i;

// ---------------------------------------------------------------- 1. ProbaLab desk copy: no EPL
const M = require("../members-tips-model.js");
const pl = M.TIPSTERS.probalab;
for (const k of ["focus", "pitch", "blurb", "countNote", "openNote"]) {
  assert.ok(!EPL.test(String(pl[k] || "")), `ProbaLab tipster ${k} must not mention EPL: ${pl[k]}`);
}
assert.equal(pl.focus, "NBA, NFL & NHL");
// 18 Dec 2026 wording (real bookmaker odds): "across NBA, NFL, and NHL, graded at ..."
assert.match(pl.pitch, /across NBA, NFL, and NHL, graded at real Australian bookmaker odds\./);
assert.match(pl.blurb, /across NBA, NFL, and NHL, graded at real Australian bookmaker odds\./);
assert.ok(!EPL.test(JSON.stringify(M.tipsterMeta("probalab"))), "tipsterMeta(probalab) has no EPL");

// lobby card (members-lobby.js): the liveCard({ id: "probalab", ... }) block
const lobby = read("members-lobby.js");
const plCardStart = lobby.indexOf('id: "probalab"');
assert.ok(plCardStart > 0, "ProbaLab lobby card found");
const plCard = lobby.slice(plCardStart, lobby.indexOf("})", plCardStart));
assert.ok(!EPL.test(plCard), "ProbaLab lobby card must not mention EPL");
assert.match(plCard, /focus: "The ProbaLab System · NBA · NFL · NHL",/);
assert.match(plCard, /across NBA, NFL, and NHL, graded at real Australian bookmaker odds\./);

// public system panel on /members (13 Dec 2026: one members system, no desk list)
const page = await (await membersGet()).text();
const plLine = page.match(/<section class="panel" id="probalabSystem">[\s\S]*?<\/section>/);
assert.ok(plLine, "The ProbaLab System panel on /members");
assert.ok(!EPL.test(plLine[0]), "ProbaLab System panel must not mention EPL");
assert.match(plLine[0], /across NBA, NFL &amp; NHL/);

// ---------------------------------------------------------------- 2. Manage billing → Whop
assert.equal(WHOP_ORDERS_URL, WHOP_ORDERS);
const lobbyPane = page.slice(page.indexOf('id="lobbyPane"'));
assert.ok(lobbyPane.includes(`<a ${WHOP_LINK} data-billing="whop" title="Manage or cancel on Whop">Manage billing</a>`), "lobby Manage billing opens Whop in a new tab");
assert.ok(!page.includes('href="/members/billing"'), "/members no longer links the Stripe billing page");

const billing = await (await billingGet()).text();
assert.ok(billing.includes(`href="${WHOP_ORDERS}" target="_blank" rel="noopener noreferrer"`) && billing.includes("Manage or cancel on Whop"), "/members/billing hands off to Whop");
assert.ok(!/billing-portal|billingForm|Open billing portal|Stripe/i.test(billing), "/members/billing no longer calls the Stripe portal");

const welcome = await (await welcomeGet()).text();
assert.ok(welcome.includes(`<a ${WHOP_LINK} data-billing="whop">Whop</a>`) && !welcome.includes('href="/members/billing"'), "welcome page cancel link → Whop");
assert.ok(read("functions/members/discord.js").includes(`<a ${WHOP_LINK} data-billing="whop">Whop</a>`), "Discord link page cancel link → Whop");

// ---------------------------------------------------------------- 3. Legal copy names Whop, not Stripe
const privacy = read("privacy.html");
assert.match(privacy, /Subscription checkout and recurring billing are processed by Whop\./);
assert.match(privacy, /We do not store full card numbers\./);
assert.ok(!/Stripe/.test(privacy), "privacy no longer names Stripe as the processor");
const terms = read("terms.html");
assert.match(terms, /Subscription checkout and recurring billing are processed by Whop\. We do not store full card numbers\./);
assert.ok(terms.includes(`<a ${WHOP_LINK}>Whop orders page</a>`));
assert.ok(!/Stripe/.test(terms), "terms no longer name Stripe");
const refund = await (await refundGet()).text();
assert.match(refund, /Checkout and recurring billing are processed by Whop\./);
assert.ok(refund.includes(`<a ${WHOP_LINK} data-billing="whop">Whop</a>`) && !/Stripe/.test(refund), "refund page → Whop");

// ---------------------------------------------------------------- 4. Pricing on Terms / Refunds = live Founding Pass
const OLD_TIERS = /US\$(24|240|39|390)\b|\$(24|240|39|390)\/(month|year)/;
const CHECKOUT = "Current subscription pricing and billing currency are always displayed clearly at Whop checkout before you purchase.";
for (const [name, txt] of [["terms", terms], ["refund", refund]]) {
  assert.ok(!OLD_TIERS.test(txt), `${name}: old Stripe-era price tiers removed`);
  assert.ok(txt.includes("$29/month, locked in for as long as your subscription stays active"), `${name}: live Founding Pass price`);
  assert.ok(txt.includes(CHECKOUT), `${name}: pricing and currency shown at Whop checkout`);
}

console.log("polish-epl-whop.test.mjs ok");

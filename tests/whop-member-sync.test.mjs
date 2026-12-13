// /api/whop-member-sync (called by the Supabase whop-webhook function), /api/password-setup (self-serve on /members)
// and the /members/welcome password-setup-link mode. Network is mocked: Supabase, Resend and Discord.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { onRequestPost as syncPost } from "../functions/api/whop-member-sync.js";
import { onRequestPost as setupPost, GENERIC_REPLY } from "../functions/api/password-setup.js";
import { fillPasswordSetupEmail, adminSecretMatches } from "../functions/_shared/password-setup.js";
import { onRequestGet as welcomeGet } from "../functions/members/welcome.js";

const SECRET = "test-admin-secret-0123456789";
const baseEnv = {
  MEMBERS_ADMIN_SECRET: SECRET, SUPABASE_SERVICE_ROLE_KEY: "svc", RESEND_API_KEY: "re_test",
  DISCORD_BOT_TOKEN: "bot", DISCORD_CLIENT_SECRET: "cs", DISCORD_CLIENT_ID: "123456789012345678",
  DISCORD_GUILD_ID: "223456789012345678", DISCORD_PREMIUM_ROLE_ID: "323456789012345678", DISCORD_ROLE_SYNC: "on",
};
let allow = [], links = [], calls = [], resendStatus = 200;
const j = (b, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "content-type": "application/json" } });
globalThis.fetch = async (url, init = {}) => {
  const u = String(url), m = init.method || "GET";
  calls.push({ u, m, body: init.body ? JSON.parse(init.body) : null, headers: init.headers || {} });
  if (u.includes("/rest/v1/member_allowlist")) return j(allow);
  if (u.includes("/rest/v1/member_discord_links")) return m === "GET" ? j(links) : new Response(null, { status: 204 });
  if (u.includes("/auth/v1/admin/users") && m === "GET") return j({ users: [{ id: "u1", email: "buyer@example.com", email_confirmed_at: "x" }] });
  if (u.includes("/auth/v1/admin/generate_link")) return j({ action_link: "https://zwdpsereqicvzbtfrrnd.supabase.co/auth/v1/verify?token=T&type=recovery" });
  if (u.startsWith("https://api.resend.com/")) return resendStatus === 200 ? j({ id: "em_1" }) : j({ error: { message: "dup" } }, resendStatus);
  if (u.startsWith("https://discord.com/api/")) return new Response(null, { status: 204 });
  return j({});
};
const req = (path, body, headers = {}) => new Request("https://probalabsports.com" + path, {
  method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body),
});
const sync = (body, secret = SECRET, env = baseEnv) => syncPost({ request: req("/api/whop-member-sync", body, secret ? { "x-members-admin-secret": secret } : {}), env });
const find = (pred) => calls.filter(pred);

// ---------------------------------------------------------------- auth: fails closed
assert.equal((await sync({ action: "welcome", email: "buyer@example.com" }, "wrong-secret-value")).status, 401);
assert.equal((await sync({ action: "welcome", email: "buyer@example.com" }, null)).status, 401);
assert.equal((await sync({ action: "welcome", email: "buyer@example.com" }, SECRET, { ...baseEnv, MEMBERS_ADMIN_SECRET: "" })).status, 503, "no secret configured");
assert.equal((await adminSecretMatches(new Request("https://x/", { headers: { "x-members-admin-secret": SECRET } }), baseEnv)).ok, true);

// ---------------------------------------------------------------- welcome
allow = [{ role: "member", active: true }]; links = [{ email: "buyer@example.com", discord_user_id: "423456789012345678" }]; calls = [];
let r = await (await sync({ action: "welcome", email: "Buyer@Example.com", idempotency_key: "mem_1" })).json();
assert.deepEqual(r, { ok: true, action: "welcome", email: "sent", discord: "granted" });
const gl = find((c) => c.u.includes("/auth/v1/admin/generate_link"))[0];
assert.deepEqual(gl.body, { type: "recovery", email: "buyer@example.com", redirect_to: "https://probalabsports.com/members/welcome" });
const mail = find((c) => c.u.startsWith("https://api.resend.com/"))[0];
assert.equal(mail.body.from, "ProbaLab Sports <hello@probalabsports.com>");
assert.deepEqual(mail.body.to, ["buyer@example.com"]);
assert.match(mail.body.html, /verify\?token=T&amp;type=recovery/);
assert.match(mail.body.text, /Link your Discord account: https:\/\/probalabsports\.com\/members\/discord/);
assert.equal(mail.headers["idempotency-key"], "whop-welcome:mem_1", "one welcome per Whop membership");
assert.ok(find((c) => c.u.startsWith("https://discord.com/") && c.m === "PUT").length === 1, "returning member gets the role back");

allow = [{ role: "member", active: false }]; calls = [];
r = await (await sync({ action: "welcome", email: "buyer@example.com" })).json();
assert.equal(r.skipped, "not-active");
assert.equal(find((c) => c.u.startsWith("https://api.resend.com/")).length, 0, "never welcomes an inactive email");

resendStatus = 409; allow = [{ role: "member", active: true }];
r = await (await sync({ action: "welcome", email: "buyer@example.com", idempotency_key: "mem_1" })).json();
assert.equal(r.email, "already-sent", "a repeat welcome is not an error");
resendStatus = 200;

// ---------------------------------------------------------------- revoke
allow = [{ role: "member", active: false }]; calls = [];
r = await (await sync({ action: "revoke", email: "buyer@example.com" })).json();
assert.deepEqual(r, { ok: true, action: "revoke", discord: "removed" });
const del = find((c) => c.u.startsWith("https://discord.com/") && c.m === "DELETE")[0];
assert.match(del.u, /\/guilds\/223456789012345678\/members\/423456789012345678\/roles\/323456789012345678$/);

allow = [{ role: "member", active: true }]; calls = [];
r = await (await sync({ action: "revoke", email: "buyer@example.com" })).json();
assert.equal(r.skipped, "still-active", "never strips an active member");
assert.equal(find((c) => c.u.startsWith("https://discord.com/")).length, 0);
r = await (await sync({ action: "revoke", email: "jwcobley@gmail.com" })).json();
assert.equal(r.skipped, "protected", "owner keeps the role");
assert.equal((await sync({ action: "nope", email: "buyer@example.com" })).status, 400);
assert.equal((await sync({ action: "revoke", email: "not-an-email" })).status, 400);

// ---------------------------------------------------------------- /api/password-setup: same reply for everyone
const setup = (body) => setupPost({ request: req("/api/password-setup", body), env: baseEnv });
allow = [{ role: "member", active: true }]; calls = [];
r = await (await setup({ email: "buyer@example.com" })).json();
assert.deepEqual(r, { ok: true, message: GENERIC_REPLY });
const m2 = find((c) => c.u.startsWith("https://api.resend.com/"))[0];
assert.match(m2.headers["idempotency-key"], /^pw-setup:buyer@example\.com:\d+$/, "one email per address per 10 minutes");
assert.match(m2.body.subject, /Set your ProbaLab Members password/);
for (const rows of [[], [{ role: "member", active: false }]]) {
  allow = rows; calls = [];
  r = await (await setup({ email: "someone@example.com" })).json();
  assert.deepEqual(r, { ok: true, message: GENERIC_REPLY }, "non-members get the same reply");
  assert.equal(find((c) => c.u.startsWith("https://api.resend.com/")).length, 0);
}
allow = [{ role: "member", active: true }]; calls = [];
r = await (await setup({ email: "buyer@example.com", website: "http://spam" })).json();
assert.deepEqual(r, { ok: true, message: GENERIC_REPLY });
assert.equal(calls.length, 0, "honeypot: nothing looked up or sent");
assert.equal((await setup({ email: "bad" })).status, 400);
globalThis.fetch = async () => { throw new Error("supabase down"); };
r = await (await setup({ email: "buyer@example.com" })).json();
assert.deepEqual(r, { ok: true, message: GENERIC_REPLY }, "errors are not revealed");

// ---------------------------------------------------------------- email copy + /members/welcome link mode
const w = fillPasswordSetupEmail({ link: "https://x.test/verify?a=1&b=2", kind: "welcome" });
assert.match(w.subject, /Set your ProbaLab Members password/);
assert.match(w.html, /href="https:\/\/x\.test\/verify\?a=1&amp;b=2"/);
assert.match(w.text, /then open ProbaLab Members \(The ProbaLab System\)\./);
assert.doesNotMatch(w.text, /John's Tips|Sniper|NFL Totals/);
assert.match(w.text, /18\+\. Gamble responsibly/);
const wp = await (await welcomeGet()).text();
assert.match(wp, /sb\.auth\.updateUser\(\{ password: p1 \}\)/, "link mode saves the password on the signed-in session");
assert.match(wp, /detectSessionInUrl: true/);
assert.match(wp, /fetch\("\/api\/membership-activate"/, "Stripe checkout flow unchanged");
assert.match(wp, /Send password setup link/, "expired link points back to the self-serve form");
const ix = readFileSync(new URL("../functions/api/whop-member-sync.js", import.meta.url), "utf8");
assert.ok(!/console\.log\([^)]*(secret|token|link)/i.test(ix), "never logs secrets or links");
console.log("whop-member-sync.test.mjs ok");

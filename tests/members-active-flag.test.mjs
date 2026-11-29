// member_allowlist.active (Whop Founding Pass, 29 Nov 2026): a deactivated row keeps existing with active = false.
// Service-key checks (they bypass RLS) must respect it, and a Stripe grant must turn it back on.
import assert from "node:assert/strict";
import { isActiveMember } from "../functions/_shared/discord-roles.js";
import { setMemberAccess } from "../functions/_shared/membership.js";

const env = { SUPABASE_SERVICE_ROLE_KEY: "service-test" };
const calls = [];
let allowRows = [];
globalThis.fetch = async (url, init = {}) => {
  calls.push({ url: String(url), method: init.method || "GET", body: init.body ? JSON.parse(init.body) : null });
  const j = (b) => new Response(JSON.stringify(b), { status: 200, headers: { "content-type": "application/json" } });
  if (String(url).includes("/rest/v1/member_allowlist") && (init.method || "GET") === "GET") return j(allowRows);
  if (String(url).includes("/auth/v1/admin/users")) return j({ users: [{ id: "u1", email: "a@b.co", email_confirmed_at: "x" }] });
  return new Response("", { status: 201 });
};

allowRows = [{ role: "member", active: true }];
assert.equal(await isActiveMember(env, "a@b.co"), true);
assert.match(calls.at(-1).url, /select=role,active/);
allowRows = [{ role: "member", active: false }];
assert.equal(await isActiveMember(env, "a@b.co"), false, "deactivated Whop member gets no Discord role");
allowRows = [];
assert.equal(await isActiveMember(env, "a@b.co"), false);
allowRows = [{ role: "owner" }]; // before the column existed: no active field = active
assert.equal(await isActiveMember(env, "a@b.co"), true);

allowRows = [{ email: "a@b.co", role: "member" }];
calls.length = 0;
await setMemberAccess(env, { email: "a@b.co", grant: true });
const post = calls.find((c) => c.method === "POST" && c.url.includes("/rest/v1/member_allowlist"));
assert.deepEqual(post.body, { email: "a@b.co", role: "member", active: true }, "Stripe grant re-activates the row");
console.log("members-active-flag.test.mjs ok");

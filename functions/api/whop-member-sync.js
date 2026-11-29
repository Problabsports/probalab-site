// POST /api/whop-member-sync: called by the Supabase whop-webhook function only.
// Header x-members-admin-secret must equal MEMBERS_ADMIN_SECRET (set the same value in Cloudflare Pages and as a
// Supabase Edge Function secret). Fails closed: no secret configured = 503 for every request.
//   { action: "welcome", email }  new or returning Whop member (active row): password-setup email + Discord role back
//   { action: "revoke",  email }  membership ended (inactive row): remove the Discord Premium role
// The member_allowlist row is checked here too, so a call can never welcome an inactive email or strip an active one.
import { isOwnerEmail, isValidEmail, jsonResponse, normalizeEmail, publicOrigin } from "../_shared/membership.js";
import { syncDiscordRoleForEmail } from "../_shared/discord-roles.js";
import { adminSecretMatches, hasActiveMembership, sendPasswordSetup } from "../_shared/password-setup.js";

export async function onRequestPost(ctx) {
  const env = ctx.env || {};
  const auth = await adminSecretMatches(ctx.request, env);
  if (!auth.ok) return jsonResponse({ ok: false, error: auth.status === 503 ? "not configured" : "unauthorized" }, auth.status);

  let body = {};
  try { body = await ctx.request.json(); } catch { body = {}; }
  const action = String(body.action || "");
  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) return jsonResponse({ ok: false, error: "invalid email" }, 400);

  try {
    if (action === "welcome") {
      if (!(await hasActiveMembership(env, email))) return jsonResponse({ ok: true, skipped: "not-active" });
      const url = new URL(ctx.request.url);
      const mail = await sendPasswordSetup(env, {
        email, kind: "welcome", origin: publicOrigin(ctx.request, env), hostname: url.hostname,
        idempotencyKey: body.idempotency_key ? `whop-welcome:${String(body.idempotency_key)}` : `whop-welcome:${email}`,
      });
      const discord = await syncDiscordRoleForEmail(env, email, true); // a returning member who already linked Discord
      return jsonResponse({ ok: true, action, email: mail.sent ? "sent" : mail.skipped, discord: discord.state || discord.skipped });
    }
    if (action === "revoke") {
      if (isOwnerEmail(email)) return jsonResponse({ ok: true, skipped: "protected" });
      if (await hasActiveMembership(env, email)) return jsonResponse({ ok: true, skipped: "still-active" });
      const discord = await syncDiscordRoleForEmail(env, email, false);
      return jsonResponse({ ok: discord.state !== "error", action, discord: discord.state || discord.skipped });
    }
    return jsonResponse({ ok: false, error: "unknown action" }, 400);
  } catch (err) {
    console.log("whop-member-sync failed", action, err && err.message);
    return jsonResponse({ ok: false, error: "sync failed" }, 502);
  }
}

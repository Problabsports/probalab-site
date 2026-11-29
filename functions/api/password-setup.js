// POST /api/password-setup { email, website }: "Joined on Whop or forgot password?" on /members.
// Emails a one-time password-setup link to an ACTIVE member_allowlist email. The reply is the same whether or not the
// email is a member, so the form can't be used to find out who is. At most one email per address per 10 minutes
// (Resend idempotency key per 10-minute window). `website` is a honeypot: bots that fill it get the same reply.
import { isValidEmail, jsonResponse, normalizeEmail, publicOrigin } from "../_shared/membership.js";
import { hasActiveMembership, sendPasswordSetup } from "../_shared/password-setup.js";

export const GENERIC_REPLY = "If that email has an active membership, a password setup link is on its way. Check your inbox (and spam). The link works once.";
const WINDOW_MS = 10 * 60 * 1000;

export async function onRequestPost(ctx) {
  const env = ctx.env || {};
  let body = {};
  try { body = await ctx.request.json(); } catch { body = {}; }
  const email = normalizeEmail(body.email);
  if (!isValidEmail(email)) return jsonResponse({ ok: false, error: "Enter the email you used at checkout." }, 400);
  if (String(body.website || "").trim()) return jsonResponse({ ok: true, message: GENERIC_REPLY });
  try {
    if (await hasActiveMembership(env, email)) {
      await sendPasswordSetup(env, {
        email, kind: "reset", origin: publicOrigin(ctx.request, env), hostname: new URL(ctx.request.url).hostname,
        idempotencyKey: `pw-setup:${email}:${Math.floor(Date.now() / WINDOW_MS)}`,
      });
    }
  } catch (err) {
    console.log("password-setup failed", err && err.message); // same reply: never reveal membership or errors
  }
  return jsonResponse({ ok: true, message: GENERIC_REPLY });
}

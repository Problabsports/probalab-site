// Password setup for members who joined on Whop (no password yet) or forgot theirs.
// A Supabase recovery link (admin generate_link) lands on /members/welcome, where the member picks a password.
// Sent through Resend from hello@probalabsports.com. Never log or return the link, token or keys.
import {
  DISCORD_INVITE, DISCORD_LINK_URL, FROM_EMAIL, LOGO_URL, ensureAuthUser, isValidEmail, normalizeEmail,
  shouldSendWelcomeTo, supabaseAdmin,
} from "./membership.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** True when this email has an ACTIVE member or owner row (service key: bypasses RLS, so check the flag here). */
export async function hasActiveMembership(env, email) {
  const rows = await supabaseAdmin(env, "GET",
    `/rest/v1/member_allowlist?select=role,active&email=ilike.${encodeURIComponent(normalizeEmail(email))}`);
  return Array.isArray(rows) && rows.some((r) => r && r.active !== false && ["member", "owner", "admin"].includes(String(r.role || "").toLowerCase()));
}

/** One-time Supabase recovery link that signs the member in on redirectTo, so they can set a password. */
export async function passwordSetupLink(env, email, redirectTo) {
  const data = await supabaseAdmin(env, "POST", "/auth/v1/admin/generate_link",
    { type: "recovery", email: normalizeEmail(email), redirect_to: redirectTo });
  const link = (data && (data.action_link || (data.properties && data.properties.action_link))) || "";
  if (!/^https:\/\//.test(link)) throw new Error("no recovery link returned");
  return link;
}

/** kind "welcome" (new Whop member) or "reset" (asked on /members). */
export function fillPasswordSetupEmail({ link, kind = "reset" }) {
  const welcome = kind === "welcome";
  const subject = welcome ? "You're in! Set your ProbaLab Members password 🎉" : "Set your ProbaLab Members password";
  const headline = welcome ? "Welcome to ProbaLab All-Access 🎉" : "Set your members password";
  const opening = welcome
    ? "Your Founding Pass is live. Set a password for this email, then open the members desks: ProbaLab, John's Tips, Sniper and NFL Totals (Beta)."
    : "Someone (hopefully you) asked to set or reset the password for this ProbaLab Members email. If it wasn't you, ignore this email: nothing changes.";
  const text = `${headline}

${opening}

Set your password (this link works once and expires soon):
${link}

Then get your Discord alerts:
1. Join our Discord: ${DISCORD_INVITE}
2. Link your Discord account: ${DISCORD_LINK_URL}
Sign in with this email and press Link Discord. You get the Premium role straight away, and the tip channels unlock.

Link expired? Request a new one at https://probalabsports.com/members

There are no guaranteed winners. Every pick, including losses, stays on the public record: https://probalabsports.com/results

John
ProbaLab Sports

18+. Gamble responsibly. If gambling is causing you harm, call Gambling Help on 1800 858 858 or visit gamblinghelponline.org.au.`;
  const btn = (href, label) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
    <td align="center" bgcolor="#19e3ff" style="background-color:#19e3ff;border-radius:2px;">
      <a href="${esc(href)}" style="display:inline-block;padding:12px 20px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:16px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;text-decoration:none;color:#07080f;">${esc(label)}</a>
    </td></tr></table>`;
  const p = (s, extra = "") => `<p style="margin:0 0 14px;color:#e8ecf8;${extra}">${s}</p>`;
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark"><title>${esc(subject)}</title></head>
<body bgcolor="#07080f" style="margin:0;padding:0;background-color:#07080f;color:#e8ecf8;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">Set your ProbaLab Members password.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#07080f"><tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:#07080f;">
      <tr><td bgcolor="#10131f" style="background-color:#10131f;padding:20px 28px;">
        <a href="https://probalabsports.com" style="text-decoration:none;font-family:Arial,Helvetica,sans-serif;font-size:20px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;color:#e8ecf8;">
          <img src="${LOGO_URL}" width="40" height="40" alt="" style="vertical-align:middle;border:0;margin-right:10px;">Proba<span style="color:#19e3ff;">Lab</span></a>
      </td></tr>
      <tr><td style="padding:28px 28px 8px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;">
        ${p(esc(headline), "font-size:24px;line-height:1.3;font-weight:700;")}
        ${p(esc(opening))}
        ${btn(link, "Set your password")}
        ${p("This link works once and expires soon. Expired? Request a new one on the <a href=\"https://probalabsports.com/members\" style=\"color:#19e3ff;\">members page</a>.", "margin-top:14px;font-size:14px;color:#8b93b0;")}
      </td></tr>
      <tr><td style="padding:8px 28px 24px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td width="4" bgcolor="#19e3ff" style="background-color:#19e3ff;width:4px;font-size:0;">&nbsp;</td>
          <td bgcolor="#161a2a" style="background-color:#161a2a;padding:16px 18px;">
            ${p("<b>Get your Discord alerts 🔓</b>")}
            ${p("Join our Discord, then link your Discord account on the members site. Sign in with this email and press Link Discord. You get the Premium role straight away, and the tip channels unlock.")}
            ${btn(DISCORD_INVITE, "Join Discord")}
            <div style="height:10px;line-height:10px;font-size:0;">&nbsp;</div>
            ${btn(DISCORD_LINK_URL, "Link Discord")}
          </td></tr></table>
      </td></tr>
      <tr><td style="padding:0 28px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;">
        ${p("There are no guaranteed winners. Every pick, including losses, stays on the public <a href=\"https://probalabsports.com/results\" style=\"color:#19e3ff;\">record</a>.")}
        ${p("John<br>ProbaLab Sports")}
        <p style="margin:0;font-size:13px;line-height:1.5;color:#8b93b0;">18+. Gamble responsibly. If gambling is causing you harm, call Gambling Help on 1800 858 858 or visit <a href="https://www.gamblinghelponline.org.au" style="color:#19e3ff;">gamblinghelponline.org.au</a>.</p>
      </td></tr>
    </table>
  </td></tr></table>
</body></html>`;
  return { subject, text, html };
}

/** Creates the sign-in account if needed, makes a recovery link to {origin}/members/welcome and emails it.
 *  Returns { ok, sent } or { ok, skipped }. Throws on Supabase / Resend errors (callers decide what to show). */
export async function sendPasswordSetup(env, { email, kind = "reset", origin, hostname, idempotencyKey }) {
  const to = normalizeEmail(email);
  if (!isValidEmail(to)) return { ok: true, skipped: "invalid-email" };
  if (!shouldSendWelcomeTo(to, hostname, env)) return { ok: true, skipped: "test-recipient-only" };
  const apiKey = String((env && env.RESEND_API_KEY) || "");
  if (!apiKey) throw new Error("missing RESEND_API_KEY");
  await ensureAuthUser(env, to);
  const link = await passwordSetupLink(env, to, `${String(origin || "https://probalabsports.com").replace(/\/$/, "")}/members/welcome`);
  const mail = fillPasswordSetupEmail({ link, kind });
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
      ...(idempotencyKey ? { "idempotency-key": String(idempotencyKey).slice(0, 256) } : {}),
    },
    body: JSON.stringify({ from: FROM_EMAIL, to: [to], subject: mail.subject, text: mail.text, html: mail.html }),
  });
  let data = {};
  try { data = await res.json(); } catch (_) { data = {}; }
  if (!res.ok || data.error) {
    // Resend answers 409 for a repeat idempotency key: the email already went out, so that is fine.
    if (res.status === 409) return { ok: true, skipped: "already-sent" };
    throw new Error((data.error && data.error.message) || data.message || `Resend ${res.status}`);
  }
  return { ok: true, sent: true, id: data.id };
}

/** Constant-time check of the x-members-admin-secret header (same secret as the Supabase members-auth-admin function). */
export async function adminSecretMatches(request, env) {
  const expected = String((env && env.MEMBERS_ADMIN_SECRET) || "");
  if (expected.length < 16) return { ok: false, status: 503 };
  const given = request.headers.get("x-members-admin-secret") || "";
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(given)), crypto.subtle.digest("SHA-256", enc.encode(expected))]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0 ? { ok: true } : { ok: false, status: 401 };
}

// /members/billing — billing and cancellation now live on Whop (Founding Pass, 29 Nov 2026).
// This page stays routed so old links (welcome emails, phone Account tab, Discord posts) still land
// somewhere useful. It no longer calls /api/billing-portal (the legacy Stripe portal), which is left inert.
import { shell, html } from "../_shared/site.js";

export const WHOP_ORDERS_URL = "https://whop.com/orders";

export async function onRequestGet() {
  const body = `
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/members">Members</a> › <span>Billing</span></nav>
  <p class="eyebrow">// billing</p>
  <h1>Manage billing</h1>
  <p>ProbaLab Members subscriptions are billed through Whop. Update your payment method or cancel from your Whop orders page. Cancellation takes effect at the end of the period you have already paid for. See <a href="/refund">Refunds</a> for details.</p>
  <section class="panel">
    <p><a class="btn" href="${WHOP_ORDERS_URL}" target="_blank" rel="noopener noreferrer" data-billing="whop" style="display:inline-block;font-family:var(--f-display);font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#07090e;background:var(--cyan);padding:10px 18px;text-decoration:none">Manage or cancel on Whop</a></p>
    <p class="note">Sign in to Whop with the email you used at checkout. Opens whop.com in a new tab.</p>
    <p class="small">Trouble cancelling? Email <a href="mailto:hello@probalabsports.com">hello@probalabsports.com</a>. 18+. <a href="/responsible-gambling">Gamble responsibly</a>.</p>
  </section>`;
  return html(shell({
    title: "Manage billing | ProbaLab Members",
    description: "Manage or cancel your ProbaLab Members subscription on Whop.",
    path: "/members/billing",
    body,
    noindex: true,
    signup: false,
  }), 200, 0);
}

export const onRequestHead = async (ctx) => {
  const r = await onRequestGet(ctx);
  return new Response(null, { status: r.status, headers: r.headers });
};

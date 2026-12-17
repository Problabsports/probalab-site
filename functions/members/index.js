// Members: sign in when logged out; ProbaLab Members lobby when logged in. Waitlist is secondary.
import { shell, html, esc } from "../_shared/site.js";
import { WHOP_FOUNDING_URL, WHOP_FOUNDING_LABEL } from "../_shared/membership.js";
// 29 Nov 2026: the Whop All-Access Founding Pass ($29/mo) is the only offer here; the old Stripe price lines are gone.
// 13 Dec 2026: one members system. ProbaLab Members (The ProbaLab System) replaces the four tipster desks. Its settled
// record comes from /data/desks-summary.json (the hourly site-data job, from the mini's probalab desk snapshot).

const SUMMARY_STALE_MS = 48 * 3600e3;
const signed = (v, d) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(d)}`;

/** The ProbaLab desk row from desks-summary.json, or null when it is missing or over 48 hours old. */
export async function loadSystemRecord(ctx) {
  try {
    const r = await ctx.env.ASSETS.fetch(new URL("/data/desks-summary.json", ctx.request.url));
    if (!r.ok) return null;
    const j = await r.json();
    const t = Date.parse(j.generated_at);
    if (!Number.isFinite(t) || Date.now() - t > SUMMARY_STALE_MS) return null;
    return (j.desks || []).find((d) => d.id === "probalab") || null;
  } catch (_) {
    return null;
  }
}

/** "101–29 · +12.69u · ROI +9.8%" (settled, 1 unit per pick at real bookmaker odds), or "" with nothing settled. */
export function systemRecordLine(d) {
  if (!d || !(d.w + d.l > 0)) return "";
  const parts = [`${d.w}–${d.l}`];
  if (typeof d.units === "number" && Number.isFinite(d.units)) parts.push(`${signed(d.units, 2)}u`);
  // roi_pct comes from the builder; the system stakes a flat 1 unit per pick, so units / settled picks is the same ROI
  // for a summary file written before roi_pct existed.
  const roi = typeof d.roi_pct === "number" && Number.isFinite(d.roi_pct) ? d.roi_pct
    : typeof d.units === "number" && Number.isFinite(d.units) ? Math.round((1000 * d.units) / (d.w + d.l)) / 10 : null;
  if (roi != null) parts.push(`ROI ${signed(roi, 1)}%`);
  return parts.join(" · ");
}

function systemRecordHtml(d) {
  const line = systemRecordLine(d);
  if (!line) return `<p class="system-record muted">The settled record loads from the members desk. Every settled pick, wins and losses both, stays on it.</p>`;
  const when = d.updated ? new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZoneName: "short" }).format(new Date(d.updated)) : "";
  return `<p class="system-record"><span class="muted">Settled record</span> <b>${esc(line)}</b></p>
      <p class="small muted">1 unit per pick at real bookmaker odds, every settled pick counted, wins and losses both.${d.open > 0 ? ` ${esc(d.open)} pick${d.open === 1 ? "" : "s"} open.` : ""}${when ? ` Updated ${esc(when)}.` : ""}</p>`;
}

export async function onRequestGet(ctx) {
  const rec = await loadSystemRecord(ctx);
  const body = `
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <span>Members</span></nav>
  <p class="eyebrow">// members</p>
  <p id="deniedNote" class="note note-warn">That email doesn't have an active membership. <a href="#foundingPass">Join the Founding Pass</a> to get access.</p>

  <section id="bootPane" class="panel">
    <p class="muted">Checking your sign-in…</p>
  </section>

  <div id="lobbyPane" class="hidden tips-app">
    <h1>ProbaLab Members</h1>
    <p>One system, one record: <b>The ProbaLab System</b>. Public pages rate every game; the system picks the tighter set worth taking on price, across NBA, NFL &amp; NHL.</p>
    <p class="note">Picks go out on the members desk and in Discord before game time. The card below shows the system&#39;s live settled W–L, units and ROI — wins and losses both.</p>
    <div class="tips-toolbar">
      <span id="who" class="muted"></span>
      <a href="https://whop.com/orders" target="_blank" rel="noopener noreferrer" data-billing="whop" title="Manage or cancel on Whop">Manage billing</a>
      <button type="button" id="signOut">Sign out</button>
    </div>
    <p id="lobbyMeta" class="subline"></p>
    <p id="lobbyMsg" class="msg"></p>
    <div id="tipsterCards" class="tipster-grid"></div>
    <aside class="trust-strip compact" aria-label="How we keep the record honest">
        <a class="trust-item" href="/results"><span class="trust-ico" aria-hidden="true">⏱</span><span>Every pick is timestamped before tip-off</span></a>
        <a class="trust-item" href="/results.csv"><span class="trust-ico" aria-hidden="true">⬇</span><span>Download the full results CSV — losses included</span></a>
        <a class="trust-item" href="/results#picks"><span class="trust-ico" aria-hidden="true">◎</span><span>Each pick shows vs close (CLV) when we have a price</span></a>
      </aside>
  </div>

  <div id="publicPane" class="hidden">
    <h1>ProbaLab Members</h1>
    <p><b>The ProbaLab System</b> is live. Sign in to open it, or <a href="#foundingPass">join with the Founding Pass</a>. Public pages rate every game; members get the system's priced picks and its full settled record.</p>

    <section class="panel whop-cta" id="foundingPass" aria-labelledby="foundingPassTitle">
      <p class="eyebrow">// ProbaLab All-Access · Founding Pass</p>
      <h2 id="foundingPassTitle">Founding Pass: US$29/mo, 10 spots</h2>
      <p>Unlocks <b>ProbaLab Members</b>: every ProbaLab System pick across NBA, NFL &amp; NHL before game time, its full settled record, and Discord pick &amp; result alerts. Your price is locked in for as long as you stay subscribed.</p>
      <p><a class="btn whop-cta-btn" href="${WHOP_FOUNDING_URL}" target="_blank" rel="noopener noreferrer" data-whop-cta="members">${WHOP_FOUNDING_LABEL}</a></p>
      <p class="note">Checkout is on Whop. Your access is linked to the email you use there. No guaranteed winners. 18+. Cancel any time.</p>
    </section>

    <aside class="trust-strip compact" aria-label="How we keep the record honest">
        <a class="trust-item" href="/results"><span class="trust-ico" aria-hidden="true">⏱</span><span>Every pick is timestamped before tip-off</span></a>
        <a class="trust-item" href="/results.csv"><span class="trust-ico" aria-hidden="true">⬇</span><span>Download the full results CSV — losses included</span></a>
        <a class="trust-item" href="/results#picks"><span class="trust-ico" aria-hidden="true">◎</span><span>Each pick shows vs close (CLV) when we have a price</span></a>
      </aside>

    <section class="panel" id="memberSignIn">
      <h2>Sign in</h2>
      <p class="note">Use your members email and password to open ProbaLab Members.</p>
      <form id="memberLoginForm" class="login-box">
        <p class="whop-signin-note" id="whopSignInNote"><b>Already joined on Whop?</b> Sign in below with the exact email you used at checkout.</p>
        <label for="memberEmail">Email</label><br>
        <input id="memberEmail" type="email" required autocomplete="username" placeholder="you@example.com" class="field-input"><br>
        <label for="memberPassword">Password</label><br>
        <input id="memberPassword" type="password" required autocomplete="current-password" class="field-input">
        <div><button class="btn btn-primary" type="submit">Open members</button>
</div>
        <p id="memberLoginMsg" class="msg muted"></p>
      </form>
      <form id="pwSetupForm" class="pw-setup" action="/api/password-setup" method="post" novalidate>
        <p class="pw-setup-q"><b>Joined on Whop or forgot password?</b></p>
        <input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
        <button type="submit" id="pwSetupBtn" class="link-btn">Send password setup link</button>
        <p class="small muted">Uses the email above. The link sets your password, then opens ProbaLab Members.</p>
        <p id="pwSetupMsg" class="msg" role="status" aria-live="polite"></p>
      </form>
    </section>

    <section class="panel" id="probalabSystem">
      <h2>The ProbaLab System</h2>
      <p>The system takes the model's qualified picks across NBA, NFL &amp; NHL and records every one at real bookmaker odds (the best available price before the start): 1 unit per pick, settled, wins and losses both.</p>
      ${systemRecordHtml(rec)}
      <p>This is the priced record. The public <a href="/results">Results</a> page measures how accurate the model's win chances are; units and ROI live here, where picks are taken on price.</p>
      <p>All of it is in the Founding Pass: US$29/mo, 10 founding spots, locked in for as long as you stay subscribed. <a href="${WHOP_FOUNDING_URL}" target="_blank" rel="noopener noreferrer" data-whop-cta="members-desks">Join on Whop</a>.</p>
      <p class="note">No guaranteed winners. 18+. Cancel any time. Losses stay on the record.</p>
    </section>


    <section class="panel prose" id="not-for-everyone">
      <h2>This isn't for everyone</h2>
      <p>ProbaLab Members publishes The ProbaLab System's picks and its full record. There are <b>no guaranteed winners</b> and <b>no risk-free returns</b>. Models and tipsters have losing runs. Every pick and every result is posted — wins and losses — on the public <a href="/results">Results</a> page and in the CSV.</p>
      <p>This rewards patience and discipline, not quick wins. It is <b>18+ only</b>. If you bet, stake only what you can afford to lose. Read our <a href="/responsible-gambling">responsible gambling</a> commitment.</p>
    </section>

    <section class="panel" id="members-faq">
      <h2>Members FAQ</h2>
      <details class="faq-item"><summary>Which sports are covered?</summary>
        <p>The ProbaLab System covers the sports we publish publicly: NBA, NFL and NHL. We do not tip sports that are not live on the site.</p>
      </details>
      <details class="faq-item"><summary>How are tips delivered?</summary>
        <p>Picks appear on the ProbaLab Members desk on this site, with Discord alerts when a pick qualifies. <a href="/members/discord">Link your Discord</a> to get the Premium role and the members channels. There is no Telegram channel.</p>
      </details>
      <details class="faq-item"><summary>How many tips per day?</summary>
        <p>It varies. The system only posts picks that pass its rules — some days several, some days none. There is no fixed daily quota.</p>
      </details>
      <details class="faq-item"><summary>What is a unit?</summary>
        <p>A unit is a flat stake size used to keep the record comparable. The ProbaLab System records 1 unit per pick at real bookmaker odds (the best available price before the start). Units are for tracking, not a staking plan.</p>
      </details>
      <details class="faq-item"><summary>How are results verified?</summary>
        <p>Picks are timestamped before the start and frozen when the game begins. Finished results stay on the public <a href="/results">Results</a> page and in the downloadable CSV — nothing is deleted after a loss.</p>
      </details>
      <details class="faq-item"><summary>Can I cancel? How do payments work?</summary>
        <p>Yes. Join with the <a href="#foundingPass">Founding Pass</a> (US$29/mo, 10 spots); checkout and billing are on Whop. Cancel any time from your Whop account. Access continues until the end of the period you have paid for. See <a href="/refund">Refunds</a>.</p>
      </details>
    </section>

    <section class="panel" id="joinMembers">
      <h2>Not a member yet?</h2>
      <p>Join with the Founding Pass: ProbaLab Members (The ProbaLab System), with Discord pick &amp; result alerts. US$29/mo, 10 founding spots, locked in for as long as you stay subscribed.</p>
      <p><a class="btn" href="${WHOP_FOUNDING_URL}" target="_blank" rel="noopener noreferrer" data-whop-cta="members-bottom">${WHOP_FOUNDING_LABEL}</a></p>
      <p class="note">18+ only. Cancel any time. <a href="/refund">Refunds</a> · <a href="/responsible-gambling">Gamble responsibly</a>.</p>
    </section>

  </div>

  <link rel="stylesheet" href="/members-tips.css">
  <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js"></script>
  <script src="/members-tips-model.js"></script>
  <script src="/members-owner.js"></script>
  <script src="/members-lobby.js"></script>`;

  const page = shell({
    title: "Members | ProbaLab",
    description: "ProbaLab Members: The ProbaLab System's priced picks and full settled record across NBA, NFL & NHL. All-Access Founding Pass, US$29/mo, 10 spots.",
    path: "/members",
    body,
    noindex: false,
    signup: false,
    ogImage: "/og-members-v2.png", // 13 Dec 2026: ProbaLab Members · The ProbaLab System + Founding Pass US$29/mo (tools/og/og-members.html)
  });
  return html(page, 200, 60);
}

export const onRequestHead = async (ctx) => {
  const r = await onRequestGet(ctx);
  return new Response(null, { status: r.status, headers: r.headers });
};

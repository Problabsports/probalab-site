// Members: sign in when logged out; tipster lobby when logged in. Waitlist is secondary.
import { shell, html } from "../_shared/site.js";
import { WHOP_FOUNDING_URL, WHOP_FOUNDING_LABEL } from "../_shared/membership.js";
// 29 Nov 2026: the Whop All-Access Founding Pass ($29/mo) is the only offer here; the old Stripe price lines are gone.

export async function onRequestGet() {
  const body = `
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <span>Members</span></nav>
  <p class="eyebrow">// members</p>
  <p id="deniedNote" class="note" style="display:none;color:var(--orange)">That email doesn't have an active membership. <a href="#foundingPass">Join the Founding Pass</a>, or use the waitlist below.</p>

  <section id="bootPane" class="panel">
    <p class="muted">Checking your sign-in…</p>
  </section>

  <div id="lobbyPane" class="hidden tips-app">
    <h1>Tipsters</h1>
    <p>Public pages rate every game. Members get access to tipsters who pick a tighter set, each with their own strategy, and a live record you can check against the ProbaLab board.</p>
    <p class="note">Tips go out on the desks and in Discord before game time. Each card below shows the desk&#39;s live W–L and units from the latest snapshot — wins and losses both.</p>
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
    <h1>Sign in to ProbaLab members</h1>
    <p>Tipster desks are live. Sign in to open them, or <a href="#foundingPass">join with the Founding Pass</a>. Public pages rate every game; members get access to tipsters who pick a tighter set with their own strategy.</p>

    <section class="panel whop-cta" id="foundingPass" aria-labelledby="foundingPassTitle">
      <p class="eyebrow">// ProbaLab All-Access · Founding Pass</p>
      <h2 id="foundingPassTitle">Founding Pass: $29/mo, 10 spots</h2>
      <p>Unlocks 3 core desks (<b>ProbaLab</b>, <b>John's Desk</b> &amp; <b>Sniper</b>) + <b>NFL Totals (Beta)</b>, with Discord pick &amp; result alerts.</p>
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
      <p class="note">Use your members email and password to open the tipster lobby.</p>
      <form id="memberLoginForm" class="login-box">
        <p class="whop-signin-note" id="whopSignInNote"><b>Already joined on Whop?</b> Sign in below with the exact email you used at checkout.</p>
        <label for="memberEmail">Email</label><br>
        <input id="memberEmail" type="email" required autocomplete="username" placeholder="you@example.com" style="width:100%;max-width:360px;background:var(--bg);color:var(--ink);border:1px solid var(--line-hi);padding:10px 12px;font:15px var(--f-body);margin:0 0 10px"><br>
        <label for="memberPassword">Password</label><br>
        <input id="memberPassword" type="password" required autocomplete="current-password" style="width:100%;max-width:360px;background:var(--bg);color:var(--ink);border:1px solid var(--line-hi);padding:10px 12px;font:15px var(--f-body);margin:0 0 10px">
        <div><button class="btn" type="submit" style="display:inline-block;border:0;cursor:pointer;font-family:var(--f-display);font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#07080f;background:var(--cyan);padding:10px 18px">Open members</button>
</div>
        <p id="memberLoginMsg" class="msg muted"></p>
      </form>
      <form id="pwSetupForm" class="pw-setup" action="/api/password-setup" method="post" novalidate>
        <p class="pw-setup-q"><b>Joined on Whop or forgot password?</b></p>
        <input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
        <button type="submit" id="pwSetupBtn" class="link-btn">Send password setup link</button>
        <p class="small muted">Uses the email above. The link sets your password, then opens the members desks.</p>
        <p id="pwSetupMsg" class="msg" role="status" aria-live="polite"></p>
      </form>
    </section>

    <section class="panel">
      <h2>Live tipster desks</h2>
      <p>Sign in to open a desk. Each tipster keeps its own record, separate from the public board.</p>
      <ul class="desk-list">
        <li><button type="button" class="tipster-name-btn" data-tipster-info="john" aria-expanded="false" aria-haspopup="dialog"><b>John's Tips</b></button> — sports betting with laser-focused, data-driven analysis</li>
        <li><button type="button" class="tipster-name-btn" data-tipster-info="probalab" aria-expanded="false" aria-haspopup="dialog"><b>ProbaLab</b></button> — site green and Best value picks across NBA, NFL &amp; NHL</li>
        <li><button type="button" class="tipster-name-btn" data-tipster-info="sniper" aria-expanded="false" aria-haspopup="dialog"><b>Closing Line Sniper</b></button> — flat 1u head-to-head value backs: 65%+ model chance in NBA, NFL &amp; NHL, with at least a 3-point model edge.</li>
        <li><button type="button" class="tipster-name-btn" data-tipster-info="nfl-weather" aria-expanded="false" aria-haspopup="dialog"><b>NFL Totals</b></button> <span class="badge taken">Beta</span> — NFL game totals. Unders only · early sample. Flat 1 unit.</li>
      </ul>
      <p>Tips go out on the desks and in Discord before game time. Each desk keeps its own live record — W–L and units, with CLV when we have a price, wins and losses both.</p>
      <p>All of these desks are in the Founding Pass: 3 core desks + NFL Totals (Beta), $29/mo, 10 spots. <a href="${WHOP_FOUNDING_URL}" target="_blank" rel="noopener noreferrer" data-whop-cta="members-desks">Join on Whop</a>.</p>
      <p class="note">No guaranteed winners. 18+. Cancel any time. Losses stay on the record.</p>
    </section>


    <section class="panel prose" id="not-for-everyone">
      <h2>This isn't for everyone</h2>
      <p>ProbaLab members desks publish tipsters' picks and their records. There are <b>no guaranteed winners</b> and <b>no risk-free returns</b>. Models and tipsters have losing runs. Every pick and every result is posted — wins and losses — on the public <a href="/results">Results</a> page and in the CSV.</p>
      <p>This rewards patience and discipline, not quick wins. It is <b>18+ only</b>. If you bet, stake only what you can afford to lose. Read our <a href="/responsible-gambling">responsible gambling</a> commitment.</p>
    </section>

    <section class="panel" id="members-faq">
      <h2>Members FAQ</h2>
      <details class="faq-item"><summary>Which sports are covered?</summary>
        <p>Live desks cover the sports we publish publicly: NBA, NFL, NHL, Premier League, Championship and tennis. Each tipster lists the sports it tips. We do not tip sports that are not live on the site.</p>
      </details>
      <details class="faq-item"><summary>How are tips delivered?</summary>
        <p>Tips appear on the members tipster desks on this site. Some desks also send Discord alerts when a tip qualifies. <a href="/members/discord">Link your Discord</a> to get the Premium role and the members channels. There is no Telegram channel.</p>
      </details>
      <details class="faq-item"><summary>How many tips per day?</summary>
        <p>It varies. Tipsters only post when they see value on their own rules — some days several, some days none. There is no fixed daily quota.</p>
      </details>
      <details class="faq-item"><summary>What is a unit?</summary>
        <p>A unit is a flat stake size used to keep records comparable. Most desks record 1 unit per tip unless the tipster says otherwise. Units are for tracking, not a staking plan.</p>
      </details>
      <details class="faq-item"><summary>How are results verified?</summary>
        <p>Picks are timestamped before the start and frozen when the game begins. Finished results stay on the public <a href="/results">Results</a> page and in the downloadable CSV — nothing is deleted after a loss.</p>
      </details>
      <details class="faq-item"><summary>Can I cancel? How do payments work?</summary>
        <p>Yes. Join with the <a href="#foundingPass">Founding Pass</a> ($29/mo, 10 spots); checkout and billing are on Whop. Cancel any time from your Whop account. Access continues until the end of the period you have paid for. See <a href="/refund">Refunds</a>.</p>
      </details>
    </section>

    <section class="panel" id="joinMembers">
      <h2>Not a member yet?</h2>
      <p>Join with the Founding Pass: 3 core desks (ProbaLab, John's Desk &amp; Sniper) + NFL Totals (Beta), with Discord pick &amp; result alerts. $29/mo, 10 spots.</p>
      <p><a class="btn" href="${WHOP_FOUNDING_URL}" target="_blank" rel="noopener noreferrer" data-whop-cta="members-bottom">${WHOP_FOUNDING_LABEL}</a></p>
      <p class="note">18+ only. Cancel any time. <a href="/refund">Refunds</a> · <a href="/responsible-gambling">Gamble responsibly</a>.</p>
    </section>

    <section class="panel">
      <h2>Or join the waitlist</h2>
      <p>If you're not ready to pay, leave your email and we will write when you ask us to.</p>
      <form class="signup main" id="waitlistForm" action="/api/members-waitlist" method="post" data-waitlist>
        <label for="wl-email"><b>Email me when a seat opens</b></label>
        <p>No spam. Waitlist mail only.</p>
        <div class="srow">
          <input id="wl-email" type="email" name="email" required maxlength="254" placeholder="you@example.com" autocomplete="email">
          <input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
          <input type="hidden" name="source" value="members">
          <button type="submit">Join waitlist</button>
        </div>
        <p class="small">Unsubscribe any time. 18+. <a href="/privacy">Privacy</a></p>
        <p class="msg" id="wlMsg" role="status"></p>
      </form>
    </section>
  </div>

  <style>
    .whop-cta { border: 1px solid var(--magenta, #ff2fc0); background: linear-gradient(160deg, rgba(255,47,192,.10), rgba(25,227,255,.06) 70%); box-shadow: 0 0 28px rgba(255,47,192,.16); }
    .whop-cta h2 { margin-top: 0; }
    .whop-cta .whop-cta-btn { display: inline-block; min-height: 48px; box-sizing: border-box; padding: 13px 20px; border-radius: 10px; background: var(--magenta, #ff2fc0); color: #fff; font-family: var(--f-display); font-weight: 700; letter-spacing: .05em; text-transform: uppercase; text-decoration: none; box-shadow: 0 0 22px rgba(255,47,192,.45); }
    .whop-cta .whop-cta-btn:focus-visible { outline: 2px solid var(--cyan, #19e3ff); outline-offset: 2px; }
    .whop-signin-note { margin: 0 0 10px; padding: 8px 10px; border-left: 3px solid var(--cyan, #19e3ff); background: rgba(25,227,255,.07); font-size: 14px; }
    .pw-setup { margin: 16px 0 0; padding: 12px 0 0; border-top: 1px solid var(--line-hi, #2a3150); }
    .pw-setup-q { margin: 0 0 6px; }
    .pw-setup .hp { position: absolute; left: -9999px; width: 1px; height: 1px; opacity: 0; }
    .pw-setup .link-btn { min-height: 44px; border: 1px solid var(--cyan, #19e3ff); border-radius: 8px; background: none; color: var(--cyan, #19e3ff); cursor: pointer; font: 600 14px var(--f-body); padding: 10px 16px; }
    .pw-setup .link-btn:disabled { opacity: .6; cursor: progress; }
    @media (max-width: 480px) { .whop-cta .whop-cta-btn { display: block; text-align: center; } }
  </style>
  <link rel="stylesheet" href="/members-tips.css">
  <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js"></script>
  <script src="/members-tips-model.js"></script>
  <script src="/members-owner.js"></script>
  <script src="/members-lobby.js"></script>`;

  const page = shell({
    title: "Members | ProbaLab",
    description: "Sign in to ProbaLab members, or join the All-Access Founding Pass ($29/mo, 10 spots). Live tipster desks, each with its own record.",
    path: "/members",
    body,
    noindex: false,
    signup: false,
  });
  return html(page, 200, 60);
}

export const onRequestHead = async (ctx) => {
  const r = await onRequestGet(ctx);
  return new Response(null, { status: r.status, headers: r.headers });
};

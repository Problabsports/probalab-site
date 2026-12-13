// /join: since 29 Nov 2026 members join through the Whop All-Access Founding Pass ($29/mo) on /members, so /join
// redirects there (old links, Discord posts, props CTAs keep working). The Stripe pricing page below is kept,
// unrouted, as renderStripeJoinPage for a return to Stripe checkout.
import { shell, html } from "./_shared/site.js";
import { currentOffer, FOUNDING_CAP, offerFromUsedCount } from "./_shared/membership.js";

export async function onRequestGet(ctx) {
  return Response.redirect(new URL("/members#foundingPass", ctx.request.url).toString(), 302);
}

function offerOrFallback(env) {
  return currentOffer(env).catch((err) => {
    console.log("join offer failed", err && err.message);
    return offerFromUsedCount(0, FOUNDING_CAP);
  });
}

export async function renderStripeJoinPage(ctx) {
  const offer = await offerOrFallback(ctx.env || {});
  const founding = offer.foundingOpen;
  const remaining = offer.foundingRemaining;
  const monthly = offer.monthly;
  const yearly = offer.yearly;
  const heading = founding ? "Join ProbaLab Members" : "Join ProbaLab Members";
  const priceNote = founding
    ? "Founding price, locked for life while you stay subscribed."
    : "The founding offer is now closed. Standard pricing is shown below.";
  const remainingLine = founding
    ? (remaining == null
      ? `${FOUNDING_CAP} founding spots.`
      : `${remaining} of ${FOUNDING_CAP} founding spots left.`)
    : "";
  const yearlySave = founding ? "Two months free versus monthly." : "Two months free versus monthly.";

  const body = `
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/members">Members</a> › <span>Join</span></nav>
  <p class="eyebrow">// join</p>
  <h1>${heading}</h1>
  <p>Members get ProbaLab Members (The ProbaLab System): every system pick across NBA, NFL &amp; NHL before game time with its full settled record, live pick alerts in Discord, and the members newsletter. There are no guaranteed winners. Every pick, including losses, stays on the public <a href="/results">Results</a> record.</p>
  <p class="note">${priceNote}${remainingLine ? " " + remainingLine : ""}</p>

  <form id="joinForm" class="join-form">
    <section class="panel">
      <p class="join-signin">Already a member? <a href="/members#memberSignIn">Sign in</a></p>
      <label for="joinEmail"><b>Email</b></label>
      <p class="note">We'll send your welcome email and sign-in to this address.</p>
      <input id="joinEmail" name="email" type="email" required maxlength="254" autocomplete="email" placeholder="you@example.com" class="field-input field-input-wide">

      <fieldset class="join-plans">
        <legend>Choose a plan</legend>
        <label class="join-plan">
          <input type="radio" name="interval" value="month" checked>
          <span>
            <b>${founding ? "Founding monthly" : "Monthly"}</b>
            <span class="join-price">${monthly.label}</span>
            ${founding ? `<span class="note">Locked for life.</span>` : ""}
          </span>
        </label>
        <label class="join-plan">
          <input type="radio" name="interval" value="year">
          <span>
            <b>${founding ? "Founding yearly" : "Yearly"}</b>
            <span class="join-price">${yearly.label}</span>
            <span class="note">${yearlySave}</span>
          </span>
        </label>
      </fieldset>

      <label class="join-agree">
        <input id="joinAgree" type="checkbox" required>
        <span>I am 18 or over and agree to the <a href="/terms">Terms</a>, <a href="/privacy">Privacy policy</a> and <a href="/refund">Refunds</a>. I understand this is not betting advice.</span>
      </label>

      <div><button class="btn btn-primary btn-spaced" type="submit">Continue to payment</button></div>
      <p id="joinMsg" class="msg" role="status"></p>
      <p class="small">Checkout is in US dollars, through Stripe. Cancel any time from <a href="/members/billing">Manage billing</a>. 18+. <a href="/responsible-gambling">Gamble responsibly</a>.</p>
    </section>
  </form>

  <script>
  (function () {
    var f = document.getElementById("joinForm");
    if (!f) return;
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var m = document.getElementById("joinMsg");
      var b = f.querySelector("button[type=submit]");
      var email = document.getElementById("joinEmail").value;
      var interval = (f.querySelector("input[name=interval]:checked") || {}).value || "month";
      b.disabled = true;
      m.textContent = "Starting checkout…";
      fetch("/api/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email, interval: interval })
      })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (x) {
          var j = x.j || {};
          if (j.ok && j.url) { location.href = j.url; return; }
          m.textContent = j.error || "Could not start checkout. Please try again.";
        })
        .catch(function () { m.textContent = "Could not start checkout. Please try again."; })
        .finally(function () { b.disabled = false; });
    });
  })();
  </script>`;

  return html(shell({
    title: "Join ProbaLab Members | ProbaLab",
    description: founding
      ? `Join ProbaLab Members. Founding price ${monthly.label} or ${yearly.label}, locked for life.`
      : `Join ProbaLab Members. ${monthly.label} or ${yearly.label}. Cancel any time.`,
    path: "/join",
    body,
    signup: false,
  }), 200, 60);
}

export const onRequestHead = async (ctx) => {
  const r = await onRequestGet(ctx);
  return new Response(null, { status: r.status, headers: r.headers });
};

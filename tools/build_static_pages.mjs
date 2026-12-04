// Builds the static content pages (privacy, terms, contact, 404) with the same shell as the game pages.
// Run: node tools/build_static_pages.mjs   (from the repo root)
// 4 Dec 2026 (Phase 2): bodies are the live copy (Whop checkout, $29 Founding Pass, Members, GA4 consent, AdSense),
// backported verbatim so a rebuild never regresses legal or pricing text. Edit the bodies here, then rebuild.
import { writeFileSync } from "node:fs";
import { shell } from "../functions/_shared/site.js";

// privacy.html only: "reset your cookie choice" link handler (live since the GA4 consent banner).
const RESET_CONSENT = `<script>var rc=document.getElementById("reset-consent");if(rc)rc.addEventListener("click",function(e){e.preventDefault();try{localStorage.removeItem("pl_consent")}catch(_){}location.reload();});</script>`;

const pages = {
  "privacy.html": {
    title: "Privacy Policy | ProbaLab", path: "/privacy",
    description: "How ProbaLab handles personal information.",
    afterScripts: "\n" + RESET_CONSENT,
    body: `<div class="legal"><h1>Privacy policy</h1><p class="note">Last updated 10 November 2026</p>
<section class="panel">
<p>ProbaLab (probalabsports.com) publishes sports predictions. This policy explains what personal information we handle and why. We follow the Australian Privacy Principles in the <i>Privacy Act 1988</i> (Cth).</p>
<h2>What we collect</h2>
<ul>
<li><b>Public pages.</b> You can use the public site without signing up or telling us who you are.</li>
<li><b>Member accounts.</b> If you join ProbaLab Members, we keep the email address and password (stored as a hash by our auth provider, Supabase) you use to sign in, and whether your membership is active.</li>
<li><b>Payments.</b> Subscription checkout and recurring billing are processed by Whop. Whop processes your payment details. We do not store full card numbers. We may keep your email, your Whop membership identifier, the plan you chose, and membership status so we can provide access and handle cancellation or refunds.</li>
<li><b>Hosting and security logs.</b> Our site is served by Cloudflare. Like any web host, it processes your IP address, browser type and the pages you request, to deliver the site and protect it from abuse. Our prediction data is served from Supabase, which processes similar request data.</li>
<li><b>Fonts.</b> Pages load fonts from Google Fonts, which receives your IP address when the fonts are fetched.</li>
<li><b>Email.</b> If you email us, we keep your email address and message so we can reply.</li>
<li><b>Newsletter.</b> If you subscribe to our newsletter, we keep your email address to send it to you. Every email includes an unsubscribe link, and we never sell or share your address.</li>
</ul>
<h2>Google Analytics and cookies</h2>
<p>We use <b>Google Analytics 4</b> to understand how the site is used, for example which pages are read, roughly where visitors are (country or city, worked out from the IP address), the device and browser, how visitors arrived and how long they stay. Google Analytics 4 does not log or store IP addresses. We don't use it to identify you, and we don't combine it with your email address.</p>
<p><b>Analytics only runs if you say yes.</b> When you first visit, a banner asks for your consent. Until you click Accept, Google Analytics isn't loaded and no analytics or advertising cookies are set (we use Google Consent Mode, with everything off by default). If you accept, Google Analytics sets first-party cookies (such as <code>_ga</code> and <code>_ga_&lt;id&gt;</code>) that last up to two years. If you decline, nothing is loaded. We remember your choice in your browser's local storage.</p>
<p><b>Changing your mind or opting out.</b> You can <a href="#" id="reset-consent">reset your cookie choice</a> to see the banner again, clear this site's data in your browser, block cookies in your browser settings, or install Google's <a href="https://tools.google.com/dlpage/gaoptout" rel="nofollow">Google Analytics opt-out browser add-on</a>. You can read how Google uses data at <a href="https://policies.google.com/technologies/partner-sites" rel="nofollow">policies.google.com/technologies/partner-sites</a>.</p>
<h2>Advertising</h2>
<p>We may show ads through Google AdSense. Google and its partners may use cookies to show and measure ads, including ads based on your visits to this and other sites. Advertising cookies also stay off unless you accept. You can control personalised Google ads at <a href="https://adssettings.google.com" rel="nofollow">adssettings.google.com</a>.</p>
<p><b>Affiliate links.</b> Some links, such as Amazon links, are affiliate links. If you click one, the retailer may set its own cookies, and we may earn from qualifying purchases.</p>
<h2>How we use and share information</h2>
<p>We use it only to run the site, reply to you and send emails you've asked for. We don't sell personal information. Our service providers (Cloudflare, Supabase, Whop if you pay for membership, Google Fonts, Google Analytics if you accept, Google AdSense, Resend if we email you about membership, and, if you subscribe, our newsletter provider) may store data outside Australia, including in the United States.</p>
<h2>Age</h2>
<p>The public site and ProbaLab Members are for adults. You must be 18 or over to join or to gamble. If gambling is causing harm, call Gambling Help Online on 1800 858 858 or visit <a href="https://www.gamblinghelponline.org.au" rel="nofollow">gamblinghelponline.org.au</a>.</p>
<h2>Your choices</h2>
<p>You can ask to see, correct or delete the personal information we hold about you by emailing <a href="mailto:hello@probalabsports.com">hello@probalabsports.com</a>. If you're unhappy with how we've handled your information, contact us first; you can also complain to the Office of the Australian Information Commissioner at <a href="https://www.oaic.gov.au" rel="nofollow">oaic.gov.au</a>.</p>
<h2>Changes</h2>
<p>We'll post any changes to this policy on this page with a new date.</p>
</section></div>`,
  },
  "terms.html": {
    title: "Terms of Use | ProbaLab", path: "/terms",
    description: "The terms for using ProbaLab's predictions and website.",
    body: `<div class="legal"><h1>Terms of use</h1><p class="note">Last updated 10 November 2026</p>
<section class="panel">
<p>By using probalabsports.com you agree to these terms.</p>
<h2>Information only, not advice</h2>
<ul>
<li>Our predictions are probabilities from a statistical model. They are for information and entertainment only and are not financial or professional advice.</li>
<li>No prediction is a guarantee. A 70% pick should lose about three times in ten. Past results don't promise future results.</li>
<li>Any decision you make based on our predictions is your own responsibility.</li>
</ul>
<h2>Predictions only</h2>
<p>Our predictions are for entertainment, not advice. We don't guarantee they are accurate.</p>
<h2>Accuracy</h2>
<p>We build our numbers from public sports data, including schedules, scores and injury reports. That data can be wrong or late, and our model can be wrong. We publish every pick and its result, win or lose, but we don't promise the site will be accurate, complete or always available.</p>
<h2>Our content</h2>
<p>The predictions, text, design and code on this site belong to ProbaLab. You may share links and quote small parts with credit to ProbaLab. You may not copy the site, scrape it at scale or resell our predictions without written permission. Team and league names belong to their owners; ProbaLab is not affiliated with the NBA, the NFL or any team.</p>
<h2>Liability</h2>
<p>To the extent the law allows, ProbaLab is not liable for any loss arising from your use of the site or reliance on its predictions. Nothing in these terms excludes rights you have under the Australian Consumer Law that can't be excluded.</p>
<h2>Changes and law</h2>
<p>We may update these terms by posting a new version here. These terms are governed by the laws of Victoria, Australia.</p>
<h2>ProbaLab Members</h2>
<p>Paid membership is optional. It is 18+ only. The All-Access Founding Pass is $29/month, locked in for as long as your subscription stays active. Current subscription pricing and billing currency are always displayed clearly at Whop checkout before you purchase. Subscription checkout and recurring billing are processed by Whop. We do not store full card numbers. You can cancel at any time from your <a href="https://whop.com/orders" target="_blank" rel="noopener noreferrer">Whop orders page</a>. Access continues until the end of the period you have paid for. See our <a href="/refund">Refunds</a> page.</p>
<p>Membership content, including tipster desks and Discord alerts, is for information and entertainment only and is not betting advice. There are no guaranteed winners.</p>
<h2>Contact</h2>
<p><a href="mailto:hello@probalabsports.com">hello@probalabsports.com</a></p>
</section></div>`,
  },
  "contact.html": {
    title: "Contact | ProbaLab", path: "/contact",
    description: "Get in touch with ProbaLab.",
    body: `<div class="legal"><h1>Contact</h1>
<section class="panel">
<p>Email <a href="mailto:hello@probalabsports.com">hello@probalabsports.com</a>. We read every message and usually reply within two working days.</p>
<h2>Good reasons to write</h2>
<ul>
<li>A result, score or injury status on the site looks wrong.</li>
<li>Something on the site doesn't work on your device.</li>
<li>Questions about how the model or our record works.</li>
<li>Privacy requests, such as deleting your email address.</li>
</ul>
<p>We can't give personal advice about our predictions.</p>
</section></div>`,
  },
  "404.html": {
    title: "Page not found | ProbaLab", path: "/404", noindex: true,
    description: "This page doesn't exist.",
    body: `<h1>Page not found</h1><section class="panel"><p>That page doesn't exist.</p><p><a href="/nba">NBA predictions</a> · <a href="/nfl">NFL predictions</a> · <a href="/">Home</a></p></section>`,
  },
};

for (const [file, p] of Object.entries(pages)) {
  writeFileSync(new URL(`../${file}`, import.meta.url), shell(p));
  console.log("wrote", file);
}

// /faq: short FAQ aligned with /lights. No betting advice.
import { shell, html, ORIGIN } from "./_shared/site.js";
import { offerLineHtml, OFFER_SWAP_JS } from "./_shared/membership.js";
import { keyGreenSummary, labelLong } from "./_shared/lights.js";
import { DISCORD_INVITE_URL } from "./_shared/discord.js";

export function onRequestGet() {
  const title = "FAQ | ProbaLab";
  const description = "Short answers about ProbaLab lights, results, Best value picks (NBA only), and how the public record works.";
  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <span>FAQ</span></nav>
<p class="eyebrow">// faq</p>
<h1>Frequently asked questions</h1>
<section class="panel prose">
  <h2>What is ProbaLab?</h2>
  <p>ProbaLab publishes a win chance for every game we cover. Picks are posted before the start, frozen when the game begins, and kept on a public record — wins and losses both.</p>
</section>
<section class="panel prose">
  <h2>What do the lights mean?</h2>
  <p>Green, orange and red show how strongly the model leans. Cut-offs differ by sport: green is ${keyGreenSummary()}. <a href="/lights">How the lights work</a> explains each scale. <a href="/how-it-works">How it works</a> covers the models themselves.</p>
</section>
<section class="panel prose">
  <h2>What is ${labelLong("SUPER")}?</h2>
  <p>Best value is an NBA-only value flag, not a higher-confidence green. It marks a pick where the bookmaker price beats our fair price under the rules on the lights page. Green comes first: a green pick that is also Best value stays green, with a small Best value tag, and counts in the green record. Other sports do not use Best value.</p>
</section>
<section class="panel prose">
  <h2>Where is the track record?</h2>
  <p>The <a href="/results">Results</a> page shows finished picks across every sport, with green first. Orange and red stay on the record too — nothing is deleted. Every pick is timestamped before the start, and you can <a href="/results.csv">download the CSV</a>. “Vs close” is there when we have a price.</p>
</section>
<section class="panel prose">
  <h2>Do you have a longer history than the live site?</h2>
  <p>The live site is recent. Past-season tests of the models are on the <a href="/backtest">backtest page</a>, clearly labelled as a backtest and kept separate from the live results. A backtest is not a record of tips we published at the time, and we do not add it into the live green totals.</p>
</section>
<section class="panel prose">
  <h2>Is this betting advice?</h2>
  <p>No. The figures are for entertainment. We publish probabilities, not guarantees. A 70% pick is still meant to miss about three times in ten. Read our <a href="/responsible-gambling">responsible gambling commitment</a>.</p>
</section>
<section class="panel prose">
  <h2>Where can I get help with gambling?</h2>
  <p>In Australia, call <a href="tel:1800858858">1800 858 858</a> or visit <a href="https://www.gamblinghelponline.org.au" rel="noopener" target="_blank">Gambling Help Online</a>. To self-exclude from wagering, use <a href="https://www.betstop.gov.au" rel="noopener" target="_blank">BetStop</a>. Full detail is on our <a href="/responsible-gambling">responsible gambling</a> page.</p>
</section>
<section class="panel prose">
  <h2>How do I get the newsletter?</h2>
  <p>The newsletter now goes out in our free <a href="${DISCORD_INVITE_URL}" target="_blank" rel="noopener noreferrer">Discord</a>, along with free picks and results. 18+ only.</p>
</section>
<section class="panel prose">
  <h2>Who can join Members?</h2>
  <p>Anyone 18+ can join. Members get access to the live tipster desks, each with its own record, plus the members Discord channels. <a href="/join">Join here</a>, or <a href="/members">sign in</a> if you already have an account. ${offerLineHtml()} Cancel any time.</p>
</section>
<section class="panel prose">
  <h2>How are members tips delivered?</h2>
  <p>On the members tipster desks on this site, with Discord alerts for some desks. There is no Telegram. Tip volume varies day to day — value only, no fixed quota.</p>
</section>
<section class="panel prose">
  <h2>How are results verified?</h2>
  <p>Picks are timestamped before the start and frozen at tip-off. Wins and losses stay on <a href="/results">Results</a> and in the CSV.</p>
</section>
<p class="note">18+. <a href="/responsible-gambling">Responsible gambling</a>. For free and confidential support call <a href="tel:1800858858">1800 858 858</a> or visit <a href="https://www.gamblinghelponline.org.au" rel="noopener" target="_blank">gamblinghelponline.org.au</a>.</p>
<script>${OFFER_SWAP_JS}</script>`;
  return html(shell({
    title,
    description,
    path: "/faq",
    body,
    jsonld: { "@context": "https://schema.org", "@type": "FAQPage", name: "ProbaLab FAQ", url: `${ORIGIN}/faq`, description },
  }));
}
export const onRequestHead = async (ctx) => {
  const r = onRequestGet(ctx);
  return new Response(null, { status: r.status, headers: r.headers });
};

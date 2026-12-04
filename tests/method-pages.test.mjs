import assert from "node:assert/strict";
import { renderHowItWorksPage, renderBacktestPage } from "../functions/_shared/method-pages.js";
import { renderLightsPage, renderResultsPage } from "../functions/_shared/record-pages.js";

const how = renderHowItWorksPage();
assert.match(how, /<h1>How it works<\/h1>/);
assert.match(how, /href="\/lights"/);
assert.match(how, /href="\/backtest"/);
assert.match(how, /href="\/results"/);
assert.match(how, /NBA/);
assert.match(how, /NFL/);
assert.match(how, /NHL/);
// Phase 2.1 (5 Dec 2026): the public site is NBA, NFL and NHL only; the footer no longer names the Premier League.
assert.doesNotMatch(how, /Premier League/);
// 29 Nov 2026: Championship and tennis are paused, so How it works covers the core sports only.
// Their past-season tests stay on /backtest (checked below).
assert.doesNotMatch(how, /Championship/);
assert.doesNotMatch(how, /Tennis/);
assert.match(how, /held back/);
assert.match(how, /stays orange/);
assert.match(how, /timestamped/);
assert.match(how, /not a guarantee|not guarantees|not betting advice/i);
assert.match(how, /18\+/);

const bt = renderBacktestPage();
assert.match(bt, /Backtest — not live results/);
assert.match(bt, /not the live record/i);
assert.match(bt, /href="\/results"/);
assert.match(bt, /href="\/results\.csv"/);
assert.doesNotMatch(bt, /fold(?:ed)? into the live green/i);
assert.match(bt, /1,322/); // NBA 2025-26 games
assert.match(bt, /536 of 697/);
assert.match(bt, /162 Best value games/);
assert.doesNotMatch(bt, /\bSuper\b(?! Bowl)/, "never say Super publicly");
assert.match(bt, /592 of 919/);
assert.match(bt, /2,414 of 4,192/);
assert.match(bt, /609 of 867/);
assert.match(bt, /602 of 1,140/);
assert.match(bt, /274 of 406/);
assert.match(bt, /1,294 of 2,760/);
assert.match(bt, /19,669 of 30,189/);
assert.match(bt, /8,017 of 10,225/);
assert.match(bt, /48\.7%/); // EPL 2025-26 loss year
assert.match(bt, /53\.9%/); // NHL 2025-26 weaker year
assert.match(bt, /This page shows hit rates only/);
assert.doesNotMatch(bt, /-142\.1u|-11\.9u|-13\.5u|-24\.2u|-0\.3%|Green units at close|% ROI/);
assert.doesNotMatch(bt, /staking return|lost money at the close/);
assert.match(bt, /18\+/);
// Must not present the NHL JSON's 60% green counts as 65%+ greens
assert.doesNotMatch(bt, /652\/|1,710|3,005 green/);

const lights = renderLightsPage();
assert.match(lights, /keeps its normal confidence light/);
assert.match(lights, /stays orange/);
assert.doesNotMatch(lights, /shown as green instead/);
assert.match(lights, /href="\/how-it-works"/);
assert.match(lights, /href="\/backtest"/);

const results = renderResultsPage([], { sport: "all", light: "green" });
assert.match(results, /href="\/backtest"/);
assert.match(results, /href="\/how-it-works"/);

console.log("Method pages: assertions passed");

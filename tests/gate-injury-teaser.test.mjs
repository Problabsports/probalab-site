// Free-board gate: on a locked game the ⚠ INJURY WATCH label stays as a muted teaser, while the injury note
// (player names + "Light not changed by this") blurs and MORE is hidden / out of the tab order until unlock.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const fb = read("free-board.js");
const css = fb.slice(fb.indexOf("var CSS = ["), fb.indexOf("].join"));

// CSS: note blurred + unselectable; label never blurred; strip inert with a muted border; MORE hidden
const blurRule = css.split('",').find((r) => r.includes(".pl-lock-row .injury-watch-note"));
assert.ok(blurRule && /\.pl-lock-pf \.pf-inj-detail/.test(blurRule) && /\.pl-lock-card \.injury-watch-note/.test(blurRule), "note blurred on rows, cards and phone cards");
assert.match(blurRule, /filter:blur\(6px\)/);
assert.match(blurRule, /user-select:none/);
assert.ok(!/injury-watch-label[^{]*\{[^}]*blur/.test(css), "label is never blurred");
assert.match(css, /\.pl-lock-row \.injury-watch\{[^}]*border-color:var\(--line-hi[^}]*pointer-events:none/);
assert.match(css, /\.pl-lock-pf \.pf-card-inj\{pointer-events:none/);
// app cards fold long lists into <details>: the same descendant blur rule reaches the note inside it, the strip is
// inert, the caret hides, an already-open fold shuts, and the summary leaves the tab order
const idxHtml = read("index.html");
assert.match(idxHtml, /<details class="injury-watch injury-watch-fold" role="note"><summary class="injury-watch-sum">[^`]*<span class="injury-watch-note">/, "note sits inside the <details>");
assert.match(css, /\.pl-lock-card details\.injury-watch-fold\[open\] \.injury-watch-note\{display:none!important\}/);
assert.match(css, /\.pl-lock-card \.injury-watch-caret,/);
assert.ok(fb.includes('var INJ_CTRL = ".injury-watch-more,.injury-watch-sum,'), "summary out of the tab order when locked");
assert.match(css, /\.pl-lock-row \.injury-watch-more,[^{]*\.pl-lock-pf \.pf-inj-more\{display:none!important\}/);

// Behaviour: run the gate on 3 NBA rows (2 free + 1 locked), each with an Injury watch "more" button.
function fakeEl(tag, attrs = {}) {
  const a = { ...attrs };
  const classes = new Set();
  const e = {
    tagName: tag, children: [], parentNode: null, offsetWidth: 100, offsetHeight: 20,
    getClientRects: () => [1], style: {},
    getAttribute: (k) => (k in a ? a[k] : null), setAttribute: (k, v) => { a[k] = String(v); },
    hasAttribute: (k) => k in a, removeAttribute: (k) => { delete a[k]; }, attrs: a,
    classList: {
      add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c),
      toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)),
    },
    closest: () => null, querySelector: () => null, querySelectorAll: () => [],
    appendChild(c) { c.parentNode = e; e.children.push(c); }, insertBefore(c) { c.parentNode = e; }, remove() {},
    addEventListener() {}, set innerHTML(v) {}, nextElementSibling: null,
  };
  return e;
}
const ul = fakeEl("UL");
const rows = [1, 2, 3].map((i) => {
  const li = fakeEl("LI", { "data-sport": "nba", "data-start": new Date(Date.now() + 864e5).toISOString() });
  const more = fakeEl("BUTTON");
  const link = fakeEl("A", { href: "/nba/g" + i });
  li.querySelector = (s) => (s === "a[href]" ? link : null);
  li.querySelectorAll = (s) => (s.includes(".injury-watch-more") ? [more] : []);
  li.parentNode = ul;
  li.more = more;
  return li;
});
const ls = {};
const doc = {
  readyState: "complete", head: fakeEl("HEAD"), body: fakeEl("BODY"), documentElement: fakeEl("HTML"),
  createElement: (t) => {
    const e = fakeEl(t.toUpperCase());
    e.querySelector = () => fakeEl("FORM");
    return e;
  },
  querySelectorAll: (s) => (s === "ul.games > li[data-sport]" ? rows : s === ".pl-lock-row" ? rows.filter((r) => r.classList.contains("pl-lock-row")) : []),
  addEventListener() {},
};
const win = {
  localStorage: { getItem: (k) => ls[k] ?? null, setItem: (k, v) => { ls[k] = v; }, key: () => null, length: 0 },
  addEventListener() {},
};
vm.runInNewContext(fb, { window: win, document: doc, location: { pathname: "/nba" }, MutationObserver: class { observe() {} disconnect() {} }, setTimeout, Promise, fetch: async () => ({}) });

assert.deepEqual(rows.map((r) => r.classList.contains("pl-lock-row")), [false, false, true], "game #3 is locked");
assert.equal(rows[2].more.getAttribute("tabindex"), "-1", "locked MORE leaves the tab order");
assert.equal(rows[2].more.getAttribute("aria-disabled"), "true");
assert.equal(rows[0].more.getAttribute("tabindex"), null, "free games keep their MORE");

win.PLGate.unlock();
assert.equal(rows[2].classList.contains("pl-lock-row"), false);
assert.equal(rows[2].more.getAttribute("tabindex"), null, "unlock restores MORE");
assert.equal(rows[2].more.getAttribute("aria-disabled"), null);
assert.equal(rows[2].more.hasAttribute("data-pl-lock"), false);

// The note toggles ignore a disabled control (keyboard / programmatic clicks)
assert.match(read("phone.js"), /if \(!b \|\| b\.getAttribute\("aria-disabled"\) === "true"\) return;/);
assert.equal((read("injury-warning.js").match(/aria-disabled"\) === "true"/g) || []).length, 2, "click + hover both guarded");

console.log("gate-injury-teaser.test.mjs ok");

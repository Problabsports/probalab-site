// Phase 2: one header markup. index.html must carry renderHeader("/", { staticHome: true }) verbatim,
// and every Pages Function page gets the same structure from shell().
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderHeader, shell } from "../functions/_shared/site.js";

const idx = readFileSync(new URL("../index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");
assert.ok(idx.includes(renderHeader("/", { staticHome: true })), "index.html header is renderHeader('/', { staticHome: true }) verbatim");
const page = shell({ title: "T", description: "D", path: "/results", body: "<p>x</p>" });
for (const s of [idx, page]) {
  assert.match(s, /<header class="site top site-head" data-site-head><div class="wrap">\n  <div class="brandwrap"><a class="brand" href="\/"[^>]*>Proba<b>Lab<\/b><\/a>/);
  assert.match(s, /<nav id="site-menu" class="site-nav" aria-label="Main"><a href="\/today"/);
}
assert.match(page, /<a href="\/results" aria-current="page">Results<\/a>/, "current page marked");
assert.ok(!/discordNavSlot|id="topPick"/.test(page), "home-only slots stay on the home page");
const css = readFileSync(new URL("../site-nav.css", import.meta.url), "utf8");
assert.ok(!/transition:\s*all/.test(css), "no transition: all");
assert.match(css, /prefers-reduced-motion: reduce/);
console.log("header-sync.test.mjs ok");

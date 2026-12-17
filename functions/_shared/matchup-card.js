// Matchup card (Phase 2.1, Dec 2026): the one game card for /today, the sport pages (/nba, /nfl, /nhl) and
// /<sport>/today, on desktop (2-column grid) and phones (1 column). Server-rendered; phone.js leaves it as is.
//
//   top     sport · start time                         light pill (+ Best value tag)
//   body    [shield] Away team                         radial win-chance gauge (light colour)
//           [shield] Home team        (picked team bold, "Pick" tag)
//   strip   Fair 1.46 · Market 1.61 · +6.6% edge       edge bar when the market beats our fair price
//   foot    ⚠ 2 key injuries ▾                         one-line disclosure, note inside
//
// A settled game (Recent results) is the compact variant: no gauge or prices, a result pill (✓ 118–109) instead.
// Every card carries data attributes (sport, start, teams, pick, chance, light, prices, injury) so phone.js and
// free-board.js read the card itself rather than its text. No bookmaker names, no new data.
import { teamColor, teamMonogram, inkOn } from "./team-colors.js";
import { chanceText, shown, labelLong, scaleText } from "./lights.js";
import { injuryOf, injuryCount, injuryCountLabel, injuryPillsHtml } from "./injury-warning.js";
import { weekLabel } from "./phone-row.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const SPORT_SHORT = { nba: "NBA", nfl: "NFL", nhl: "NHL" };
const fin = (x) => x != null && x !== "" && Number.isFinite(Number(x));

/** Value threshold (model − market) for the strong edge style: same +3.0 points as the old Value badge. */
export const VALUE_MIN = 0.03;
/** The edge bar is full at +10 points. */
const EDGE_FULL = 0.10;

// ------------------------------------------------------------------ market chances (/data/market-implied.json)
const abbrKey = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const nameKey = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const MARKET_STALE_MS = 24 * 3600e3;

/** Index of the on-file market chances (no live book lookups). fresh: generated within the last 24 hours. */
export function marketIndex(raw, now = Date.now()) {
  const byId = new Map(), byMatch = new Map();
  for (const g of raw?.games ?? []) {
    if (g.game_id) byId.set(`${g.sport}:${String(g.game_id)}`, g);
    for (const [a, h] of [[g.away, g.home], [g.away_name, g.home_name]]) {
      if (!a || !h) continue;
      byMatch.set(`${g.sport}:${abbrKey(a)}@${abbrKey(h)}`, g);
      byMatch.set(`${g.sport}:${nameKey(a)}@${nameKey(h)}`, g);
    }
  }
  const generated = raw?.generated_utc ?? null;
  const age = generated ? now - new Date(generated).getTime() : Infinity;
  return { byId, byMatch, generated, gaps: raw?.gaps ?? [], fresh: Number.isFinite(age) && age >= 0 && age <= MARKET_STALE_MS };
}
export function marketFor(idx, sport, g) {
  if (!idx) return null;
  const id = g.game_id ?? g.id;
  return (id != null ? idx.byId.get(`${sport}:${String(id)}`) : null)
    || idx.byMatch.get(`${sport}:${abbrKey(g.away)}@${abbrKey(g.home)}`)
    || idx.byMatch.get(`${sport}:${nameKey(g.away_name ?? g.away)}@${nameKey(g.home_name ?? g.home)}`)
    || null;
}
export function marketPick(m, side) {
  if (!m || !side) return null;
  const v = side === "home" ? m.market_home : side === "away" ? m.market_away : null;
  return fin(v) ? Number(v) : null;
}
export const valueOf = (modelP, marketP) => (fin(modelP) && fin(marketP) ? Number(modelP) - Number(marketP) : null);
export const fairDec = (p) => (fin(p) && Number(p) > 0 ? 1 / Number(p) : null);

/** Start time on a card, Sydney clock: "Sat 1:30pm AEDT". */
const FMT = new Map();
const fmt = (tz, o) => { const k = tz + JSON.stringify(o); if (!FMT.has(k)) FMT.set(k, new Intl.DateTimeFormat("en-AU", { timeZone: tz, ...o })); return FMT.get(k); };
export function whenAEDT(iso) {
  if (!iso || !Number.isFinite(Date.parse(iso))) return "";
  const parts = fmt("Australia/Sydney", { weekday: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZoneName: "short" }).formatToParts(new Date(iso));
  const get = (t) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("weekday")} ${get("hour")}:${get("minute")}${get("dayPeriod").toLowerCase()} ${get("timeZoneName")}`;
}
/** "Sat 29 Nov" (Sydney) for settled cards. */
export function dayShortAEDT(iso) {
  if (!iso || !Number.isFinite(Date.parse(iso))) return "";
  return fmt("Australia/Sydney", { weekday: "short", day: "numeric", month: "short" }).format(new Date(iso)).replace(/,/g, "");
}
/** "Saturday 5 December" (Sydney): day headers on the boards. */
export function dayLongAEDT(iso) {
  if (!iso || !Number.isFinite(Date.parse(iso))) return "";
  return fmt("Australia/Sydney", { weekday: "long", day: "numeric", month: "long" }).format(new Date(iso)).replace(/,/g, "");
}

// ------------------------------------------------------------------ pieces
/** Team monogram shield in the team's primary colour (inline SVG, no image files). */
export function shieldSvg(sport, code, name) {
  const c = teamColor(sport, code), ink = inkOn(c), mono = teamMonogram(sport, code, name);
  return `<svg class="mc-shield" viewBox="0 0 40 46" width="40" height="46" aria-hidden="true" focusable="false" style="--tc:${c};--tc-ink:${ink}">`
    + `<path class="mc-sh-bg" d="M20 1.5 37.5 7v16.2c0 10.4-7.3 17.8-17.5 21.3C9.8 41 2.5 33.6 2.5 23.2V7z"/>`
    + `<path class="mc-sh-hi" d="M20 1.5 37.5 7v6.5H2.5V7z"/>`
    + `<text x="20" y="${mono.length > 2 ? 27.5 : 28}" text-anchor="middle" class="mc-sh-t${mono.length > 2 ? "" : " mc-sh-t2"}">${esc(mono)}</text></svg>`;
}

/** Radial win-chance gauge: a ring in the light colour, the chance in the middle (rounded down, like its light). */
export function gaugeSvg(p, light) {
  const ok = fin(p);
  const v = ok ? Math.max(0, Math.min(100, shown(Number(p)))) : 0;
  const txt = ok ? chanceText(Number(p)) : "—";
  return `<div class="mc-gauge" role="img" aria-label="Win chance ${esc(txt)}">`
    + `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" focusable="false">`
    + `<circle class="mc-g-track" cx="32" cy="32" r="27" pathLength="100"/>`
    + (ok ? `<circle class="mc-g-fill" cx="32" cy="32" r="27" pathLength="100" stroke-dasharray="${v} 100" transform="rotate(-90 32 32)"/>` : "")
    + `</svg><span class="mc-g-num" aria-hidden="true">${ok ? `${v}<small>%</small>` : "—"}</span></div>`;
}

const WARN_ICON = `<svg class="mc-warn" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><path d="M8 1.5 15 14H1z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 6v3.6M8 11.4v.2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`;

/** Injury watch: one quiet line at the card foot; the note opens inside the card. */
export function injuryFold(note) {
  const n = String(note || "").trim();
  if (!n) return "";
  return `<details class="mc-inj"><summary>${WARN_ICON}<span>${esc(injuryCountLabel(injuryCount(n)))}</span><i class="mc-caret" aria-hidden="true"></i></summary><p>${esc(n)}</p></details>`;
}

const signedPct = (v) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(1)}%`;

/** Fair 1.46 · Market 1.61 · +6.6% edge, decimals in matching tabular figures; the bar shows a positive edge. */
export function priceStrip({ p, marketP, showMarket }) {
  const f = fairDec(p);
  if (f == null) return "";
  const parts = [`<span class="mc-pr"><span class="mc-pk">Fair</span> <b>${f.toFixed(2)}</b></span>`];
  const mk = showMarket ? fairDec(marketP) : null;
  const v = showMarket ? valueOf(p, marketP) : null;
  if (mk != null) parts.push(`<span class="mc-pr"><span class="mc-pk">Market</span> <b>${mk.toFixed(2)}</b></span>`);
  let bar = "", cls = "";
  if (v != null) {
    cls = v >= VALUE_MIN ? " mc-edge-strong" : v > 0.005 ? " mc-edge-pos" : v < -0.005 ? " mc-edge-neg" : "";
    parts.push(`<span class="mc-pr mc-edge" title="Model chance minus market chance for the same side">${esc(signedPct(v))} <span class="mc-pk">edge</span></span>`);
    if (v > 0.005) bar = `<span class="mc-edgebar" aria-hidden="true"><i style="transform:scaleX(${Math.min(1, v / EDGE_FULL).toFixed(3)})"></i></span>`;
  }
  return `<div class="mc-price${cls}">${parts.join('<span class="mc-dot" aria-hidden="true">·</span>')}${bar}</div>`;
}

function lightPills(light, bestValue) {
  if (!light) return `<span class="mc-lights"><span class="mc-pill mc-pill-none">Pick soon</span></span>`;
  return `<span class="mc-lights"><span class="mc-pill">${esc(labelLong(light))}</span>${bestValue && light !== "SUPER" ? `<span class="mc-bv" title="Also Best value: the price beats our fair price. Counted in the green record.">Best value</span>` : ""}</span>`;
}

// ------------------------------------------------------------------ the card
/**
 * c: { sport, id, href, start, when?, week?, away:{code,name}, home:{code,name}, pick:"home"|"away"|null,
 *      p, light, bestValue, marketP, showMarket, injury (note), held (note), result:{won, away, home} }
 */
export function matchupCard(c) {
  const sport = String(c.sport || "").toLowerCase();
  const done = !!c.result;
  const A = c.away || {}, H = c.home || {};
  const pickName = c.pick === "home" ? H.name : c.pick === "away" ? A.name : "";
  const when = done ? dayShortAEDT(c.start) : (c.when || whenAEDT(c.start));
  const light = c.light || "";
  const v = c.showMarket ? valueOf(c.p, c.marketP) : null;
  const attrs = {
    "data-sport": sport, "data-start": c.start || "", "data-game": c.id ?? "",
    "data-abbr": `${A.code || ""}|${H.code || ""}`, "data-away": A.name || "", "data-home": H.name || "",
    "data-pick": pickName, "data-p": fin(c.p) ? Number(c.p).toFixed(4) : "", "data-light": light,
    "data-bv": c.bestValue ? "1" : "", "data-href": c.href || "",
    "data-fair": fairDec(c.p) != null ? fairDec(c.p).toFixed(2) : "",
    "data-mkt": c.showMarket && fairDec(c.marketP) != null ? fairDec(c.marketP).toFixed(2) : "",
    "data-value": v != null ? signedPct(v) : "",
    "data-inj": c.injury || "",
    "data-result": done ? `${c.result.won ? "✓" : "✕"}${c.result.away != null ? ` ${c.result.away}–${c.result.home}` : ""}` : "",
  };
  if (sport === "nfl" && c.week != null && c.week !== "") attrs["data-group"] = weekLabel(Number(c.week));
  const attrStr = Object.entries(attrs).filter(([, x]) => x !== "" && x != null).map(([k, x]) => ` ${k}="${esc(x)}"`).join("");
  const team = (t, side) => {
    const on = c.pick === side;
    const score = done && t.score != null ? `<b class="mc-score">${esc(t.score)}</b>` : "";
    return `<li class="mc-team${on ? " is-pick" : ""}">${shieldSvg(sport, t.code, t.name)}<span class="mc-tn">${esc(t.name)}</span>${on ? `<span class="mc-tag">Pick</span>` : ""}${score}</li>`;
  };
  const aria = `${A.name} at ${H.name}${when ? `, ${when}` : ""}. ${pickName ? `Our pick ${pickName}${fin(c.p) ? `, ${chanceText(Number(c.p))}` : ""}` : "Pick posted soon"}${light ? `, ${labelLong(light)}` : ""}${c.bestValue && light !== "SUPER" ? ", also Best value" : ""}${done ? `, ${c.result.won ? "won" : "lost"}` : ""}`;
  const resultPill = done
    ? `<div class="mc-res ${c.result.won ? "mc-win" : "mc-loss"}"><span class="mc-res-pill">${c.result.won ? "✓" : "✕"}${c.result.away != null ? ` ${esc(c.result.away)}–${esc(c.result.home)}` : ""}</span><span class="mc-res-p">${pickName ? `${esc(teamMonogram(sport, c.pick === "home" ? H.code : A.code, pickName))} ${esc(chanceText(Number(c.p)))}` : ""}</span></div>`
    : "";
  const held = c.held ? `<p class="mc-note">${esc(c.held)}</p>` : "";
  return `<article class="mc mc-l-${light || "none"}${done ? " mc-done" : ""}${v != null && v >= VALUE_MIN && (light === "GREEN" || light === "SUPER") ? " mc-value" : ""}"${attrStr}>`
    + (c.href ? `<a class="mc-hit" href="${esc(c.href)}" aria-label="${esc(aria)}"></a>` : "")
    + `<div class="mc-top"><span class="mc-meta"><b class="mc-sport">${esc(SPORT_SHORT[sport] || sport.toUpperCase())}</b><span class="mc-when">${esc(when)}</span></span>${lightPills(light, c.bestValue)}</div>`
    + `<div class="mc-body"><ul class="mc-teams">${team({ ...A, score: c.result?.away }, "away")}${team({ ...H, score: c.result?.home }, "home")}</ul>${done ? resultPill : gaugeSvg(c.p, light)}</div>`
    + (done ? "" : priceStrip({ p: c.p, marketP: c.marketP, showMarket: c.showMarket }))
    + (done || fairDec(c.p) == null ? "" : injuryPillsHtml(c.injury, "mc-ipill")) // right under Fair price; the % stays
    + held
    + (done ? "" : injuryFold(c.injury))
    + `</article>`;
}

export const cardGrid = (cards, cls = "") => `<div class="mc-grid${cls ? ` ${cls}` : ""}">${cards.join("")}</div>`;

// ------------------------------------------------------------------ adapters: one card from each data source
/** NBA / NFL feed game (gamesOf) → card data. */
export function cardFromFeedGame(g, market) {
  const side = g.pick ? (g.pick === g.home ? "home" : g.pick === g.away ? "away" : null) : null;
  const post = g.status === "post" && g.won != null && g.home_score != null;
  const m = market ? marketFor(market, g.sport, g) : null;
  const inj = injuryOf(g);
  return {
    sport: g.sport, id: g.game_id, href: g.path, start: g.start_utc, week: g.week,
    away: { code: g.away, name: g.away_name }, home: { code: g.home, name: g.home_name },
    pick: side, p: g.pick_p, light: g.light, bestValue: !!g.best_value,
    marketP: marketPick(m, side), showMarket: !!market?.fresh,
    injury: post ? "" : inj ? inj.note : "",
    result: post ? { won: !!g.won, away: g.away_score, home: g.home_score } : null,
  };
}
/** NHL file game (nhlDataFromFiles) → card data. */
export function cardFromNhlGame(g, market) {
  const side = g.pick ? (g.pick === g.home ? "home" : g.pick === g.away ? "away" : null) : null;
  const post = g.status === "post" && g.won != null;
  const m = market ? marketFor(market, "nhl", g) : null;
  const inj = injuryOf(g);
  return {
    sport: "nhl", id: g.game_id, href: g.path || `/nhl/app#game-${g.game_id}`, start: g.start_utc,
    away: { code: g.away, name: g.away_name }, home: { code: g.home, name: g.home_name },
    pick: side, p: g.pick_p, light: g.light, bestValue: false,
    marketP: marketPick(m, side), showMarket: !!market?.fresh,
    injury: post ? "" : inj ? inj.note : "",
    result: post ? { won: !!g.won, away: g.away_score, home: g.home_score } : null,
  };
}

// ------------------------------------------------------------------ board chrome
/** One sport's block on a board: a slim header (no panel cage) and its card grid. */
export function boardSection({ id, title, day, more, cards, empty, cls = "" }) {
  return `<section class="board-sec${cls ? ` ${cls}` : ""}"${id ? ` id="${esc(id)}"` : ""}>
    <div class="board-h"><h2>${esc(title)}</h2>${day ? `<span class="board-day">${esc(day)}</span>` : ""}${more ? `<span class="board-more">${more}</span>` : ""}</div>
    ${cards.length ? cardGrid(cards, "today-games") : `<p class="board-empty">${empty}</p>`}
  </section>`;
}

/** The quiet "How lights work" disclosure for the control bar (one line per light, no badge wall). */
export function lightsDisclosure(sport = "all") {
  const s = scaleText(sport === "all" ? "nba" : sport) || scaleText("nba");
  const row = (l, label, text) => `<li class="mc-l-${l}"><i aria-hidden="true"></i><b>${esc(label)}</b><span>${esc(text)}</span></li>`;
  const bv = sport === "all" || sport === "nba";
  return `<details class="lights-how"><summary>How lights work</summary><div class="lights-how-pop"><ul>`
    + row("GREEN", "Green", `${s.GREEN} win chance: our top picks`)
    + (bv ? row("SUPER", labelLong("SUPER"), "NBA: the price beats our fair price") : "")
    + row("ORANGE", "Orange", `${s.ORANGE}: a lean`)
    + row("RED", "Red", `${s.RED}: close to a coin flip`)
    + `</ul><p>Fair = 1 ÷ our win chance. Edge = our chance minus the market's.</p><a href="/lights">How the lights work →</a></div></details>`;
}

/** Sport switcher for the sport pages' control bar: All goes to /today, each sport to its own page. */
export const sportPageHref = (id) => (id === "all" ? "/today" : `/${id}`);

/** Group label for an upcoming card: NFL by week, everything else by Sydney day. */
export const groupLabel = (c) => (c.sport === "nfl" && c.week != null && c.week !== "" ? weekLabel(Number(c.week)) : dayLongAEDT(c.start));

/**
 * The sport pages' board (/nba, /nfl, /nhl and /<sport>/today): title + one count line, the control bar, then the
 * upcoming cards grouped by day (NFL: week), then Recent results as compact settled cards, then the long-form copy.
 * upcoming / recent: card data (matchupCard input), already filtered and sorted.
 */
export function sportBoard({ crumbs, h1, countLine, bar, upcoming, recent = [], emptyHtml, afterHtml = "" }) {
  const groups = [];
  const at = new Map();
  for (const c of upcoming) {
    const k = groupLabel(c);
    if (!at.has(k)) { at.set(k, groups.length); groups.push({ k, cards: [] }); }
    groups[at.get(k)].cards.push(c);
  }
  const board = groups.length
    ? groups.map((g) => boardSection({ title: g.k, cards: g.cards.map(matchupCard) })).join("\n")
    : emptyHtml;
  const results = recent.length ? boardSection({ title: "Recent results", cards: recent.map(matchupCard), cls: "board-results" }) : "";
  return `${crumbs}
  <div class="board-head"><h1>${h1}</h1>${countLine ? `<p class="board-count">${countLine}</p>` : ""}</div>
  ${bar}
  ${board}
  ${results}
  ${afterHtml}`;
}

/** The single, quiet Founding Pass row at the foot of /today. */
export function foundingBridge() {
  return `<aside class="founding-bridge" aria-label="Founding Pass">
    <p><b>ProbaLab Members</b><span>The ProbaLab System: priced picks &amp; its full settled record</span></p>
    <a class="btn" href="/join">See the Founding Pass →</a>
  </aside>`;
}

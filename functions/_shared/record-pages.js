// Shared track-record pages for every sport ProbaLab covers.
// Grading rules match the existing per-sport records exactly. Light thresholds are not changed.
// Units are not invented: the public record is wins and losses, not a staking record.
import { getFeed, gamesOf, shell, html, esc, chip, bvTag, sportName, ORIGIN } from "./site.js";
import { greenViewLabel } from "./game-filters.js";
import { discordCta } from "./discord.js";
import { LIGHTS as LIGHTS_CFG, gameLight, shownLight, scaleText, sportCfg, gameSports, labelLong, greenSummary, bestValueSports, bestValueMinP, chanceText } from "./lights.js";

export const EPL_LIGHTS_FROM = LIGHTS_CFG.games.epl.lights_from; // lights.json: EPL matches before this have no light

// Paused sports keep their rows on /results but without a link (their pages show a paused notice).
// EPL joined them on 29 Nov 2026 (site is NBA, NFL and NHL only; /epl* redirects home).
const PAUSED_LINKLESS = new Set(["epl", "championship", "tennis"]);
export const SPORT_ORDER = ["nba", "nfl", "nhl", "epl", "championship", "tennis"];

const NHLN = { ANA: "Anaheim Ducks", BOS: "Boston Bruins", BUF: "Buffalo Sabres", CGY: "Calgary Flames", CAR: "Carolina Hurricanes", CHI: "Chicago Blackhawks", COL: "Colorado Avalanche", CBJ: "Columbus Blue Jackets", DAL: "Dallas Stars", DET: "Detroit Red Wings", EDM: "Edmonton Oilers", FLA: "Florida Panthers", LAK: "Los Angeles Kings", MIN: "Minnesota Wild", MTL: "Montréal Canadiens", NSH: "Nashville Predators", NJD: "New Jersey Devils", NYI: "New York Islanders", NYR: "New York Rangers", OTT: "Ottawa Senators", PHI: "Philadelphia Flyers", PIT: "Pittsburgh Penguins", SJS: "San Jose Sharks", SEA: "Seattle Kraken", STL: "St. Louis Blues", TBL: "Tampa Bay Lightning", TOR: "Toronto Maple Leafs", UTA: "Utah Mammoth", VAN: "Vancouver Canucks", VGK: "Vegas Golden Knights", WSH: "Washington Capitals", WPG: "Winnipeg Jets" };

const CONF = { GREEN: "High", SUPER: "Medium (Best value)", ORANGE: "Medium", RED: "Low" };

// Display copy, built from lights.json (the live cut-offs every page uses).
export const LIGHT_COPY = Object.fromEntries(gameSports().map((s) => {
  const t = scaleText(s);
  return [s, {
    scale: sportCfg(s).scale, green: t.GREEN, orange: t.ORANGE, red: t.RED, super: bestValueSports().includes(s),
    ...(s === "nba" ? { note: "Best value is the NBA-only value flag: the bookmaker price beats our fair price. It is not a higher-confidence green. Green comes first: a green pick that is also Best value stays green, with a small Best value tag, and counts in the green record." } : {}),
    ...(s === "epl" ? { switchOn: EPL_LIGHTS_FROM } : {}),
  }];
}));

const BANDS_NBA = [[0.5, 0.55], [0.55, 0.6], [0.6, 0.65], [0.65, 0.7], [0.7, 0.8], [0.8, 1.01]];
const BANDS_SOCCER = [[0, 0.45, "Under 45%"], [0.45, 0.55, "45–55%"], [0.55, 0.65, "55–65%"], [0.65, 2, "65% or more"]];
const BANDS_TENNIS = [[0, 0.6, "Under 60%"], [0.6, 0.7, "60–70%"], [0.7, 0.8, "70–80%"], [0.8, 2, "80% or more"]];

const isTip = (l) => l === "SUPER" || l === "GREEN";
const pct = (p) => (p == null || !Number.isFinite(Number(p)) ? "—" : `${Math.round(Number(p) * 100)}%`);
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null; };
const asset = (ctx, p, d) => ctx.env.ASSETS.fetch(new URL(p, ctx.request.url)).then((r) => (r.ok ? r.json() : d)).catch(() => d);
const asList = (raw) => (Array.isArray(raw) ? raw : raw?.games ?? raw?.matches ?? []);
const sgnPct = (x) => `${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x * 100).toFixed(1)}%`;
const csvEsc = (s) => {
  const t = s == null ? "" : String(s);
  return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

function applyMarket(row, market, side) {
  if (!market || side == null) return row;
  const entry = market[row.id];
  const m = entry?.[side];
  if (m && m.posted_price && m.close_price && m.vs_close != null) {
    row.posted_price = Number(m.posted_price);
    row.close_price = Number(m.close_price);
    row.vs_close = Number(m.vs_close);
  }
  return row;
}

function soccerPickP(g) {
  if (g.pick === "home") return num(g.p_home);
  if (g.pick === "away") return num(g.p_away);
  if (g.pick === "draw") return num(g.p_draw);
  return null;
}

function soccerLight(sport, start, pickP) {
  if (sport === "epl" && (!start || start < EPL_LIGHTS_FROM)) return null;
  if (pickP == null) return null;
  return gameLight(sport, pickP);
}

export function rowsFromFeed(sport, data) {
  const rows = [];
  for (const g of data.games ?? []) {
    if (!g.pick || g.status !== "post" || g.won == null) continue;
    rows.push({
      id: String(g.game_id ?? g.id),
      sport,
      start_utc: g.start_utc ?? null,
      posted_utc: g.first_posted ?? null,
      last_update_utc: g.last_updated ?? null,
      posted_note: g.first_posted ? null : "Frozen at start · exact post time is not on file",
      home: g.home_name ?? g.home,
      away: g.away_name ?? g.away,
      pick: g.pick_name ?? g.pick,
      pick_p: num(g.pick_p),
      light: g.light ?? null,
      best_value: !!g.best_value,
      won: !!g.won,
      home_score: g.home_score ?? null,
      away_score: g.away_score ?? null,
      score: g.home_score != null && g.away_score != null ? `${g.away_score}–${g.home_score}` : "",
      href: g.path ?? `/${sport}#game-${g.game_id ?? g.id}`,
      close_price: num(g.close_price),
      posted_price: num(g.posted_price),
      vs_close: num(g.vs_close),
      clv: num(g.clv),
    });
  }
  return rows;
}

export function rowsFromNhl({ picks, pretip, grades, market }) {
  const SN = pretip?.games ?? {};
  const pickList = asList(picks);
  const byId = new Map(pickList.map((g) => [String(g.game_id ?? g.id), g]));
  const ids = new Set([...Object.keys(SN), ...byId.keys()]);
  const rows = [];
  for (const id of ids) {
    const sn = SN[id];
    if (!sn || typeof sn.won !== "boolean") continue;
    const g = byId.get(id) ?? {};
    const gr = (grades ?? {})[id];
    const home = g.home, away = g.away;
    const pickSide = sn.pick === home ? "home" : sn.pick === away ? "away" : (sn.pick === "home" || sn.pick === "away" ? sn.pick : null);
    const pickAbbr = pickSide === "home" ? home : pickSide === "away" ? away : sn.pick;
    const home_score = gr?.home_score ?? g.home_score ?? null;
    const away_score = gr?.away_score ?? g.away_score ?? null;
    const row = {
      id,
      sport: "nhl",
      start_utc: g.start_utc ?? g.kickoff_utc ?? g.puck_drop_utc ?? g.date ?? null,
      posted_utc: g.created_at ?? null,
      last_update_utc: null,
      posted_note: "Recorded chance is the snapshot frozen at puck drop.",
      home: NHLN[home] ?? home,
      away: NHLN[away] ?? away,
      pick: NHLN[pickAbbr] ?? pickAbbr,
      pick_p: num(sn.pick_p),
      light: sn.light ?? null,
      won: !!sn.won,
      home_score,
      away_score,
      score: home_score != null && away_score != null ? `${away_score}–${home_score}` : "",
      href: `/nhl#game-${id}`,
      close_price: null, posted_price: null, vs_close: null, clv: null,
    };
    applyMarket(row, market, pickSide);
    rows.push(row);
  }
  return rows;
}

export function rowsFromSoccer(sport, { picks, grades, market }) {
  const rows = [];
  for (const g of asList(picks)) {
    const id = String(g.game_id ?? g.id);
    const gr = (grades ?? {})[id];
    if (!gr?.graded) continue;
    const pickP = soccerPickP(g);
    const pickName = g.pick === "home" ? g.home : g.pick === "away" ? g.away : "Draw";
    const home_score = gr.home_score ?? g.home_score ?? null;
    const away_score = gr.away_score ?? g.away_score ?? null;
    const row = {
      id,
      sport,
      start_utc: g.start_utc ?? null,
      posted_utc: g.first_posted ?? g.created_at ?? null,
      last_update_utc: g.last_updated ?? null,
      posted_note: (g.first_posted || g.created_at) ? null : "Frozen at start · exact post time is not on file",
      home: g.home,
      away: g.away,
      pick: pickName,
      pick_p: pickP,
      light: soccerLight(sport, g.start_utc, pickP),
      won: !!gr.correct,
      home_score,
      away_score,
      score: home_score != null && away_score != null ? `${home_score}–${away_score}` : "",
      href: `/${sport}#game-${id}`,
      close_price: null, posted_price: null, vs_close: null, clv: null,
      result: gr.result ?? null,
    };
    applyMarket(row, market, g.pick);
    rows.push(row);
  }
  return rows;
}

export function rowsFromTennis({ picks, market }) {
  const matches = asList(picks);
  const rows = [];
  for (const m of matches) {
    const won = m.result === "won" ? true : m.result === "lost" ? false : (m.right == null ? null : !!m.right);
    if (won == null) continue;
    const id = String(m.id ?? m.game_id);
    const side = m.pick;
    const pickP = m.pick_pct != null ? (Number(m.pick_pct) > 1 ? Number(m.pick_pct) / 100 : Number(m.pick_pct)) : num(m.pick_p);
    const row = {
      id,
      sport: "tennis",
      start_utc: m.start_utc ?? null,
      posted_utc: m.first_posted ?? m.created_at ?? null,
      last_update_utc: m.last_updated ?? null,
      posted_note: (m.first_posted || m.created_at) ? "Frozen at the first serve." : "Frozen at the first serve · exact post time is not on file",
      home: m.player_a,
      away: m.player_b,
      pick: side === "a" ? m.player_a : side === "b" ? m.player_b : m.pick_name ?? side,
      pick_p: pickP,
      light: m.light ? shownLight("tennis", m.light, pickP) : null,
      won,
      home_score: null,
      away_score: null,
      score: `${m.score ?? ""}${m.retired ? " ret." : ""}`.trim(),
      href: `/tennis#game-${id}`,
      close_price: null, posted_price: null, vs_close: null, clv: null,
      extra: [m.tournament, m.round].filter(Boolean).join(" · "),
    };
    applyMarket(row, market, side);
    rows.push(row);
  }
  return rows;
}

export function tally(rows) {
  const done = rows.slice().sort((a, b) => String(b.start_utc ?? "").localeCompare(String(a.start_utc ?? "")));
  const n = done.length, w = done.filter((g) => g.won).length;
  const exp = done.reduce((a, g) => a + (g.pick_p ?? 0), 0);
  const brier = n ? done.reduce((a, g) => a + ((g.pick_p ?? 0) - (g.won ? 1 : 0)) ** 2, 0) / n : null;
  const byLight = {};
  for (const l of ["GREEN", "SUPER", "ORANGE", "RED", null]) {
    const xs = done.filter((g) => (g.light ?? null) === l);
    if (!xs.length && l === null) continue;
    byLight[l ?? "NONE"] = { n: xs.length, w: xs.filter((g) => g.won).length, exp: xs.reduce((a, g) => a + (g.pick_p ?? 0), 0) };
  }
  const vcs = done.filter((g) => g.vs_close != null);
  const close = {
    n: vcs.length,
    beat: vcs.filter((g) => g.vs_close > 0).length,
    mean: vcs.length ? vcs.reduce((a, g) => a + g.vs_close, 0) / vcs.length : null,
  };
  const posted = done.filter((g) => g.posted_utc).length;
  return { done, n, w, exp, brier, byLight, close, posted, tips: { n: done.filter((g) => isTip(g.light)).length, w: done.filter((g) => isTip(g.light) && g.won).length } };
}

export function seasonLabel(sport, rows, feedSeason) {
  if ((sport === "nba" || sport === "nfl") && feedSeason) return `${feedSeason - 1}–${String(feedSeason).slice(2)}`;
  if (sport === "tennis") {
    const years = rows.map((r) => r.start_utc && new Date(r.start_utc).getUTCFullYear()).filter(Boolean);
    return years.length ? String(Math.max(...years)) : "2026";
  }
  return "2026–27";
}

function bandLabel(lo, hi, given) {
  if (given) return given;
  return hi >= 1 || hi > 1 ? `${Math.round(lo * 100)}%+` : `${Math.round(lo * 100)}–${Math.min(100, Math.round(hi * 100))}%`;
}

function bandsFor(sport, done) {
  const spec = sport === "epl" || sport === "championship" ? BANDS_SOCCER : sport === "tennis" ? BANDS_TENNIS : BANDS_NBA.map(([lo, hi]) => [lo, hi, null]);
  return spec.map(([lo, hi, label]) => {
    const xs = done.filter((g) => g.pick_p != null && g.pick_p >= lo && g.pick_p < hi);
    return { lo, hi, label: bandLabel(lo, hi, label), n: xs.length, exp: xs.length ? xs.reduce((a, g) => a + g.pick_p, 0) / xs.length : null, hit: xs.length ? xs.filter((g) => g.won).length / xs.length : null, wins: xs.filter((g) => g.won).length };
  });
}

function calibChart(bands, xmin) {
  const W = 560, Hh = 360, pad = 44;
  const minX = xmin ?? Math.min(0.5, ...bands.filter((b) => b.n).map((b) => b.lo));
  const span = 1 - minX || 0.5;
  const X = (p) => pad + ((p - minX) / span) * (W - 2 * pad);
  const Y = (p) => Hh - pad - p * (Hh - 2 * pad);
  const xticks = [];
  for (let v = Math.ceil(minX * 10) / 10; v <= 1.001; v += 0.1) xticks.push(Math.round(v * 10) / 10);
  const grid = [0, 0.25, 0.5, 0.75, 1].map((v) => `<line x1="${pad}" x2="${W - pad}" y1="${Y(v)}" y2="${Y(v)}" stroke="#1e293b"/><text x="${pad - 8}" y="${Y(v) + 4}" text-anchor="end" fill="#94a3b8" font-size="11">${v * 100}%</text>`).join("")
    + xticks.map((v) => `<text x="${X(v)}" y="${Hh - pad + 18}" text-anchor="middle" fill="#94a3b8" font-size="11">${Math.round(v * 100)}%</text>`).join("");
  const dots = bands.filter((b) => b.n).map((b) => `<circle cx="${X(b.exp).toFixed(1)}" cy="${Y(b.hit).toFixed(1)}" r="${(4 + Math.sqrt(b.n) * 2).toFixed(1)}" fill="#19e3ff" fill-opacity=".75"><title>${b.label}: predicted ${pct(b.exp)}, happened ${pct(b.hit)} (${b.n} games)</title></circle>`).join("");
  return `<svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="Calibration chart: predicted chance against how often it happened">${grid}
    <line x1="${X(Math.max(minX, 0.4))}" y1="${Y(Math.max(minX, 0.4))}" x2="${X(1)}" y2="${Y(1)}" stroke="#ff2fc0" stroke-dasharray="5 5"/>${dots}
    <text x="${W / 2}" y="${Hh - 6}" text-anchor="middle" fill="#94a3b8" font-size="12">Model's chance for the predicted winner</text>
    <text x="14" y="${Hh / 2}" transform="rotate(-90 14 ${Hh / 2})" text-anchor="middle" fill="#94a3b8" font-size="12">How often it happened</text></svg>`;
}

function timeCell(iso, fallback) {
  if (!iso) return fallback ? `<span class="posted-note">${esc(fallback)}</span>` : "—";
  return `<time datetime="${esc(iso)}" data-local>${esc(iso.replace("T", " ").replace(/\.\d+Z$/, " UTC").replace(/Z$/, " UTC"))}</time>`;
}

function closeCell(g) {
  if (g.vs_close == null) return "—";
  const cls = g.vs_close > 0 ? "pos" : g.vs_close < 0 ? "neg" : "";
  const price = g.posted_price != null ? `$${Number(g.posted_price).toFixed(2)} ` : "";
  return `${price}<b class="${cls}">${sgnPct(g.vs_close)}</b>`;
}

function resultCell(g) {
  const mark = `<span class="${g.won ? "pos" : "neg"}">${g.won ? "✓" : "✕"}</span>`;
  return g.score ? `${mark} ${esc(g.score)}` : mark;
}

function matchLabel(g) {
  if (g.sport === "tennis") return `${g.home} v ${g.away}`;
  if (g.sport === "epl" || g.sport === "championship") return `${g.home} v ${g.away}`;
  return `${g.away} @ ${g.home}`;
}

const LIGHT_FILTERS = ["green", "all", "super", "orange", "red"];
export const isGreenLight = (l) => l === "GREEN" || l === "SUPER";

export function lightTally(rows, light) {
  const xs = rows.filter((r) => (r.light ?? null) === light);
  return { n: xs.length, w: xs.filter((r) => r.won).length };
}

/**
 * Flat 1-unit staking on finished Green + Best value picks that have a recorded posted price
 * (same set as the Results units chart). Win pays price − 1, loss costs 1.
 * roi_pct = pnl_u / priced_picks * 100.
 */
export function unitsTally(rows) {
  const priced = rows.filter((r) => isGreenLight(r.light) && r.won != null && r.posted_price != null && Number(r.posted_price) > 1);
  let pnl = 0, w = 0;
  for (const r of priced) {
    if (r.won) { pnl += Number(r.posted_price) - 1; w += 1; } else pnl -= 1;
  }
  const n = priced.length;
  return {
    priced_picks: n,
    w,
    l: n - w,
    pnl_u: Math.round(pnl * 100) / 100,
    roi_pct: n ? Math.round((pnl / n) * 1000) / 10 : null,
  };
}

/**
 * Closing-line tracking for finished picks (any light): how many have both the posted price (timestamped before
 * the start) and the closing price on file. beat = posted price longer than the close; mean = average vs close.
 */
export function clvCoverage(rows) {
  const done = rows.filter((r) => r.won != null);
  const tracked = done.filter((r) => r.posted_price != null && r.close_price != null && r.vs_close != null);
  const n = done.length, t = tracked.length;
  return {
    picks: n,
    tracked: t,
    pct: n ? Math.floor((1000 * t) / n) / 10 : null, // floored: never rounds 99.96% up to 100%
    beat: tracked.filter((r) => r.vs_close > 0).length,
    mean: t ? Math.round((tracked.reduce((a, r) => a + r.vs_close, 0) / t) * 10000) / 10000 : null,
  };
}
export const CLV_SPORTS = ["nba", "nfl"]; // sports whose feed carries posted + closing prices

/** /results proof panel: closing-line tracking per sport + what Green and Best value mean. */
export function clvProofPanel(views) {
  const lines = CLV_SPORTS.map((sp) => {
    const v = views.find((x) => x.sport === sp && !x.error);
    if (!v) return "";
    const c = clvCoverage(v.rows || []);
    if (!c.picks) return "";
    return `<li><b>${esc(v.name || sp.toUpperCase())}</b>: ${c.tracked} of ${c.picks} finished picks (${c.pct}%) have the posted price and the closing price on file.</li>`;
  }).filter(Boolean).join("");
  return `<section class="panel proof-panel" id="proof">
    <h2>How we keep it honest</h2>
    <p>Every pick is <b>timestamped before the start</b> with the price available at that moment, then frozen. At the start we record the market's <b>closing price</b> for the same side. The gap between the two is the pick's closing line value (CLV): positive means the market moved toward our pick after we posted it, negative means it moved away. Each pick's figure is in the table below and in the CSV, good or bad.</p>
    ${lines ? `<ul class="proof-list">${lines}</ul>` : ""}
    <div class="proof-defs">
      <p>${chip("GREEN")} <b>Green</b> is about confidence: our model gives the pick a <b>${esc(scaleText("nba").GREEN)}</b> win chance (NBA, NFL and NHL). These are the model's stronger calls.</p>
      <p>${chip("SUPER")} <b>${esc(labelLong("SUPER"))}</b> is about price, NBA only: the best available price is longer than our fair price (1 ÷ our win chance), so the bet is +EV against our number. It is a value flag, not a stronger green, and a green pick can carry the tag too.</p>
    </div>
  </section>`;
}

const signed = (v, digits) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(digits)}`;
/** "+12.4u · ROI +6.1% · 31–17 (48 priced, 1u flat)" or "" when nothing is priced. */
export function unitsLine(u) {
  if (!u || !u.priced_picks) return "";
  return `${signed(u.pnl_u, 2)}u · ROI ${signed(u.roi_pct, 1)}% · ${u.w}–${u.l} (${u.priced_picks} priced, 1u flat)`;
}

export function parseResultsFilters(url) {
  const u = typeof url === "string" ? new URL(url, "https://probalabsports.com") : new URL(url);
  const sportRaw = (u.searchParams.get("sport") || "all").toLowerCase();
  const lightRaw = (u.searchParams.get("light") || "green").toLowerCase();
  const sport = sportRaw === "all" || SPORT_ORDER.includes(sportRaw) ? sportRaw : "all";
  const light = LIGHT_FILTERS.includes(lightRaw) ? lightRaw : "green";
  return { sport, light };
}

export function resultsHref({ sport = "all", light = "green" } = {}) {
  const q = new URLSearchParams();
  if (sport && sport !== "all") q.set("sport", sport);
  if (light && light !== "green") q.set("light", light);
  const s = q.toString();
  return s ? `/results?${s}` : "/results";
}

export function matchesLightFilter(row, light) {
  if (light === "all") return true;
  if (light === "green") return isGreenLight(row.light);
  if (light === "super") return row.light === "SUPER" || !!row.best_value; // every Best value tag, green ones included
  if (light === "orange") return row.light === "ORANGE";
  if (light === "red") return row.light === "RED";
  return true;
}

export function filterResultRows(rows, { sport = "all", light = "green" } = {}) {
  return rows.filter((r) => (sport === "all" || r.sport === sport) && matchesLightFilter(r, light));
}

function wl(w, n) {
  if (!n) return "—";
  return `${w}–${n - w}`;
}

function rateLine(w, n) {
  if (!n) return "no picks yet";
  return `${w} of ${n} (${pct(w / n)})`;
}

export function renderResultsCsv(rows) {
  const header = ["sport", "game_id", "kickoff_utc", "posted_utc", "last_update_utc", "posted_note", "home", "away", "pick", "chance", "light", "won", "score", "posted_price", "close_price", "vs_close"];
  const lines = [header.join(",")];
  const done = tally(rows).done;
  for (const g of done) {
    lines.push([
      g.sport, g.id, g.start_utc, g.posted_utc, g.last_update_utc, g.posted_note,
      g.home, g.away, g.pick,
      g.pick_p == null ? "" : g.pick_p.toFixed(4),
      g.light ?? "",
      g.won ? "W" : "L",
      g.score ?? "",
      g.posted_price ?? "",
      g.close_price ?? "",
      g.vs_close == null ? "" : g.vs_close.toFixed(4),
    ].map(csvEsc).join(","));
  }
  return lines.join("\n") + "\n";
}

// Back-compat name used by tests: one sport or many, every pick, no units.
export function renderRecordCsv(view) {
  const rows = (view.rows ?? []).map((r) => ({ ...r, sport: r.sport || view.sport }));
  return renderResultsCsv(rows);
}

export function csvResponse(rowsOrView) {
  const rows = Array.isArray(rowsOrView) ? rowsOrView : (rowsOrView.rows ?? []);
  return new Response(renderResultsCsv(rows), {
    status: 200,
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="probalab-results.csv"',
      "cache-control": "public, max-age=0, s-maxage=120, must-revalidate",
    },
  });
}

export function redirectToResults(ctx, { sport, csv = false } = {}) {
  const dest = new URL(csv ? "/results.csv" : "/results", ctx.request.url);
  if (!csv && sport && sport !== "all") dest.searchParams.set("sport", sport);
  return Response.redirect(dest.toString(), 302);
}

function filterNav(filters) {
  // Paused sports (Championship, tennis) keep their rows and count in All sports, but get no filter link unless
  // already selected (29 Nov 2026). ?sport=championship|tennis still works for old record links.
  const sportLinks = [["all", "All sports"], ...SPORT_ORDER.filter((s) => !PAUSED_LINKLESS.has(s) || filters.sport === s).map((s) => [s, sportName(s)])]
    .map(([id, label]) => {
      const href = resultsHref({ sport: id, light: filters.light });
      const on = filters.sport === id;
      return on ? `<span class="on">${esc(label)}</span>` : `<a href="${esc(href)}">${esc(label)}</a>`;
    }).join("");
  const lightLinks = [
    ["green", greenViewLabel(filters.sport)],
    ["all", "All lights"],
    ["super", labelLong("SUPER")],
    ["orange", "Orange"],
    ["red", "Red"],
  ].map(([id, label]) => {
    const href = resultsHref({ sport: filters.sport, light: id });
    const on = filters.light === id;
    return on ? `<span class="on">${esc(label)}</span>` : `<a href="${esc(href)}">${esc(label)}</a>`;
  }).join("");
  return `<div class="results-filters">
    <nav class="record-sports" aria-label="Filter by sport">${sportLinks}</nav>
    <nav class="record-sports light-filters" aria-label="Filter by light">${lightLinks}</nav>
  </div>
  <p class="small">The default list is ${greenViewLabel(filters.sport) === "Green picks" ? "green picks" : "Green + Best value: every green pick, plus NBA Best value picks below the green range. Best value is the NBA value pick — where the bookmaker price beats our fair price — not a higher-confidence green. A green pick that is also Best value stays green and counts once, in the green record"}. Orange and red stay on the record; choose All lights to see them. The CSV always has every pick.</p>`;
}

// ------------------------------------------------------------------ Phase 2.1 scoreboard (Dec 2026)
// /results opens on three sport cards (NBA · NFL · NHL, the live sports): big tabular Win %, Units and ROI, and a
// cumulative-units sparkline. Paused sports keep their rows in the totals, the table and the CSV; they just get no card.
export const SCOREBOARD_SPORTS = ["nba", "nfl", "nhl"];

/** Cumulative units, 1u flat at the posted price, on finished Green + Best value picks (same set as unitsTally).
 *  Falls back to net wins (+1 / −1) when a sport has no recorded prices. */
/** Units and ROI headline a scoreboard card only from this many priced picks; a smaller sample shows "—". */
export const SB_MIN_PRICED = 20;

export function sparkSeries(rows, minPriced = 2) {
  const greens = rows.filter((r) => isGreenLight(r.light) && r.won != null && r.start_utc)
    .slice().sort((a, b) => String(a.start_utc).localeCompare(String(b.start_utc)));
  const priced = greens.filter((r) => r.posted_price != null && Number(r.posted_price) > 1);
  const usePrice = priced.length >= Math.max(2, minPriced);
  const list = usePrice ? priced : greens;
  let run = 0;
  const pts = list.map((r) => (run += usePrice ? (r.won ? Number(r.posted_price) - 1 : -1) : (r.won ? 1 : -1)));
  return { kind: usePrice ? "units" : "net", pts };
}

/** Inline SVG sparkline (no axes): a zero line, the cumulative line with a soft fill, and an end dot. */
export function sparklineSvg(pts, id) {
  const W = 240, H = 56, P = 4;
  if (!pts || pts.length < 2) return `<svg class="sb-spark sb-spark-empty" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false"><line x1="${P}" x2="${W - P}" y1="${H / 2}" y2="${H / 2}"/></svg>`;
  const step = Math.max(1, Math.ceil(pts.length / 80)); // at most ~80 points
  const xs = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);
  const lo = Math.min(0, ...xs), hi = Math.max(0, ...xs), span = hi - lo || 1;
  const x = (i) => P + (i / (xs.length - 1)) * (W - 2 * P);
  const y = (v) => P + ((hi - v) / span) * (H - 2 * P);
  const line = xs.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(xs.length - 1).toFixed(1)} ${y(0).toFixed(1)} L${x(0).toFixed(1)} ${y(0).toFixed(1)} Z`;
  const up = xs[xs.length - 1] >= 0;
  return `<svg class="sb-spark ${up ? "sb-up" : "sb-down"}" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">`
    + `<defs><linearGradient id="sbg-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".28"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>`
    + `<line class="sb-zero" x1="${P}" x2="${W - P}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}"/>`
    + `<path class="sb-area" d="${area}" fill="url(#sbg-${id})"/>`
    + `<path class="sb-line" d="${line}"/>`
    + `<circle class="sb-end" cx="${x(xs.length - 1).toFixed(1)}" cy="${y(xs[xs.length - 1]).toFixed(1)}" r="3"/></svg>`;
}

const sgnFix = (v, d) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(d)}`;

/** One sport's scoreboard card. */
export function scoreCard(v, { minPriced = SB_MIN_PRICED } = {}) {
  const S = v.name || sportName(v.sport);
  const href = resultsHref({ sport: v.sport, light: "green" });
  if (v.error) {
    return `<article class="sb-card" data-sport="${esc(v.sport)}"><div class="sb-top"><h3><a href="${esc(href)}">${esc(S)}</a></h3></div><p class="sb-err">${esc(v.error)}</p></article>`;
  }
  const rows = v.rows || [];
  const g = lightTally(rows, "GREEN");
  const t = tally(rows);
  const u = unitsTally(rows);
  const sp = sparkSeries(rows, minPriced);
  const priced = u.priced_picks >= minPriced; // enough priced picks to headline units and ROI
  const winPct = g.n ? Math.round((100 * g.w) / g.n) : null;
  const units = priced ? `${sgnFix(u.pnl_u, 1)}u` : "—";
  const roi = priced && u.roi_pct != null ? `${sgnFix(u.roi_pct, 1)}%` : "—";
  const last = sp.pts.length ? sp.pts[sp.pts.length - 1] : 0;
  const sparkLab = sp.pts.length < 2 ? "No finished green picks yet"
    : sp.kind === "units" ? `Cumulative units · ${sgnFix(last, 1)}u` : `Net green wins · ${sgnFix(last, 0)}`;
  return `<article class="sb-card" data-sport="${esc(v.sport)}">
    <div class="sb-top"><h3><a href="${esc(href)}">${esc(S)}</a></h3><span class="sb-season">${esc(v.season || "")}</span></div>
    <div class="sb-figs">
      <div class="sb-fig sb-win" title="${esc(g.n ? `${g.w} of ${g.n} green picks right` : "No green picks yet")}"><b>${winPct == null ? "—" : `${winPct}<small>%</small>`}</b><span>Green win rate<br>${esc(wl(g.w, g.n))}</span></div>
      <div class="sb-fig"><b class="${priced ? (u.pnl_u >= 0 ? "pos" : "neg") : ""}">${esc(units)}</b><span>Units</span></div>
      <div class="sb-fig"><b class="${priced && u.roi_pct != null ? (u.roi_pct >= 0 ? "pos" : "neg") : ""}">${esc(roi)}</b><span>ROI</span></div>
    </div>
    <figure class="sb-chart" role="img" aria-label="${esc(`${S} ${sparkLab}`)}">${sparklineSvg(sp.pts, v.sport)}<figcaption>${esc(sparkLab)}</figcaption></figure>
    <p class="sb-foot">All picks ${esc(rateLine(t.w, t.n))} · ${priced ? `${u.priced_picks} priced, 1u flat` : `units from ${minPriced} priced picks`}</p>
  </article>`;
}

/** The three live sports as a scoreboard grid. */
export function scoreboard(views, opts = {}) {
  const cards = SCOREBOARD_SPORTS.map((s) => views.find((v) => v.sport === s)).filter(Boolean).map((v) => scoreCard(v, opts));
  return cards.length ? `<section class="record-grid sb-grid" aria-label="Results by sport">${cards.join("")}</section>` : "";
}

/** Sen.Bets-style neon cumulative units chart for finished Green picks with a recorded price. */
function resultsGrowthChart(allRows, filters) {
  const sport = filters.sport || "all";
  const sportsPresent = new Set(allRows.map((r) => r.sport).filter(Boolean));
  const greens = allRows.filter((r) => (sport === "all" || r.sport === sport) && (r.light === "GREEN" || r.light === "SUPER") && r.won != null && r.start_utc)
    .slice()
    .sort((a, b) => String(a.start_utc).localeCompare(String(b.start_utc)));
  const withPrice = greens.filter((g) => g.posted_price != null && Number(g.posted_price) > 1);
  const pills = ["all", ...SPORT_ORDER.filter((s) => sportsPresent.has(s) && (!PAUSED_LINKLESS.has(s) || sport === s))].map((id) => {
    const on = sport === id;
    const href = resultsHref({ sport: id, light: filters.light || "green" }) + "#growth";
    const label = id === "all" ? "All" : (id === "championship" ? "Champ" : id === "epl" ? "EPL" : id.toUpperCase());
    return on
      ? `<a class="gf-btn on" href="${esc(href)}" aria-current="true">${esc(label)}</a>`
      : `<a class="gf-btn" href="${esc(href)}">${esc(label)}</a>`;
  }).join("");

  if (!withPrice.length) {
    return `<section class="panel" id="growth">
      <h2>Green units</h2>
      <div class="pill-tabs game-filters sports" role="tablist" aria-label="Chart sport">${pills}</div>
      <p class="muted">No finished green picks with a recorded price in this view yet.</p>
    </section>`;
  }

  const unitOf = (g) => (g.won ? Number(g.posted_price) - 1 : -1);
  let run = 0;
  const pts = [];
  const byMonth = {};
  for (const g of withPrice) {
    const u = unitOf(g);
    run += u;
    const day = String(g.start_utc).slice(0, 10);
    pts.push({ date: day, units: run, won: g.won, u });
    const m = day.slice(0, 7);
    byMonth[m] = (byMonth[m] || 0) + u;
  }
  const byDay = new Map();
  pts.forEach((p) => byDay.set(p.date, p));
  const series = [...byDay.values()];

  const W = 800, H = 340, L = 52, R = 28, T = 18, B = 44;
  const dates = series.map((p) => p.date);
  const start = Date.parse(dates[0]), end = Date.parse(dates[dates.length - 1]);
  const vals = [0, ...series.map((p) => p.units)];
  const span = Math.max(1, Math.max(...vals) - Math.min(...vals));
  const step = [0.5, 1, 2, 5, 10, 20, 50].find((st) => span / st <= 8) || 100;
  const low = Math.floor(Math.min(...vals) / step) * step;
  const high = Math.ceil(Math.max(...vals) / step) * step || step;
  const x = (d) => L + (Date.parse(d) - start) / Math.max(864e5, end - start) * (W - L - R);
  const y = (v) => T + (high - v) / Math.max(step, high - low) * (H - T - B);
  const fu = (v) => `${v > 0 ? "+" : ""}${Number(v).toFixed(Math.abs(v) >= 10 && Number.isInteger(v) ? 0 : 2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1")}`;
  const dfmt = (d) => {
    try {
      return new Intl.DateTimeFormat("en-AU", { day: "2-digit", month: "short", timeZone: "UTC" }).format(new Date(d + "T00:00:00Z"));
    } catch { return d; }
  };
  const xy = series.map((p) => [x(p.date), y(p.units)]);
  const smooth = (pts) => {
    if (!pts.length) return "";
    if (pts.length === 1) return `M ${pts[0][0]} ${pts[0][1]}`;
    let d = `M ${pts[0][0]} ${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const cp1x = p1[0] + (p2[0] - p0[0]) / 6, cp1y = p1[1] + (p2[1] - p0[1]) / 6;
      const cp2x = p2[0] - (p3[0] - p1[0]) / 6, cp2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2[0]} ${p2[1]}`;
    }
    return d;
  };
  const line = smooth(xy);
  const area = line ? `${line} L ${xy[xy.length - 1][0]} ${y(0)} L ${xy[0][0]} ${y(0)} Z` : "";
  let grid = "";
  for (let v = low; v <= high + 1e-9; v += step) {
    const zero = Math.abs(v) < 1e-9;
    grid += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="${zero ? "rgba(138,150,171,.55)" : "rgba(138,150,171,.22)"}" stroke-dasharray="${zero ? "" : "4 6"}"${zero ? ' stroke-width="1.4"' : ""}/>`
      + `<text x="${L - 8}" y="${y(v) + 4}" text-anchor="end"${zero ? ' font-weight="700"' : ""}>${zero ? "0" : fu(v)}</text>`;
  }
  const every = Math.max(1, Math.ceil(dates.length / 8));
  dates.forEach((d, i) => {
    if (i % every === 0 || i === dates.length - 1) {
      grid += `<text x="${x(d)}" y="${H - B + 20}" text-anchor="middle">${esc(dfmt(d))}</text>`;
    }
  });
  const last = series[series.length - 1];
  const endDot = `<circle cx="${x(last.date)}" cy="${y(last.units)}" r="5" fill="#2fd7a0" stroke="#07090e" stroke-width="2"/>`
    + `<text x="${x(last.date) - 8}" y="${y(last.units) - 10}" text-anchor="end" fill="#2fd7a0" font-weight="700">${fu(last.units)}u</text>`;

  let bestM = null, bestV = -Infinity;
  for (const [m, v] of Object.entries(byMonth)) {
    if (v > bestV) { bestV = v; bestM = m; }
  }
  const n = withPrice.length;
  const total = last.units;
  const roi = n ? (total / n) : 0;
  const roiPct = `${roi > 0 ? "+" : roi < 0 ? "−" : ""}${Math.abs(roi * 100).toFixed(1)}%`;
  const growthPct = roiPct; // flat 1u → growth % equals ROI
  const monthLabel = (m) => {
    if (!m) return "—";
    try {
      return new Intl.DateTimeFormat("en-AU", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(m + "-01T00:00:00Z"));
    } catch { return m; }
  };
  const tiles = `<div class="units-tiles" aria-label="Green units summary">
    <div><span class="ut-k">Total units</span><b class="${total >= 0 ? "pos" : "neg"}">${fu(total)}u</b></div>
    <div><span class="ut-k">ROI / growth</span><b class="${roi >= 0 ? "pos" : "neg"}">${esc(roiPct)}</b></div>
    <div><span class="ut-k">Picks priced</span><b>${n}</b></div>
  </div>`;
  const summary = `<div class="chart-summary">
    <span>Total profit <b class="${total >= 0 ? "pos" : "neg"}">${fu(total)}u</b></span>
    <span>Best month <b>${bestM ? `${esc(monthLabel(bestM))} (${fu(bestV)}u)` : "—"}</b></span>
    <span>ROI <b class="${roi >= 0 ? "pos" : "neg"}">${esc(roiPct)}</b> <small>${n} × 1u</small></span>
  </div>`;

  return `<section class="panel" id="growth">
    <h2>Green units</h2>
    ${tiles}
    <div class="pill-tabs game-filters sports" role="tablist" aria-label="Chart sport">${pills}</div>
    <div class="chart-wrap">
      <svg class="units-chart results-growth" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Cumulative green units at posted price">
        <defs><linearGradient id="resultsAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2fd7a0" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="#2fd7a0" stop-opacity="0"/>
        </linearGradient>
        <filter id="resultsGlow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="2.2" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter></defs>
        ${grid}
        ${area ? `<path d="${area}" fill="url(#resultsAreaGrad)"></path>` : ""}
        ${line ? `<path d="${line}" fill="none" stroke="#2fd7a0" stroke-width="3" stroke-linejoin="round" filter="url(#resultsGlow)"/>` : ""}
        ${endDot}
        <text x="${L}" y="${H - 6}" fill="rgba(138,150,171,.85)" font-size="11">Cumulative units · green + best value · posted price</text>
      </svg>
    </div>
    ${summary}
  </section>`;
}

export function trustStrip({ compact = false } = {}) {
  const cls = compact ? "trust-strip compact" : "trust-strip";
  return `<aside class="${cls}" aria-label="How we keep the record honest">
    <a class="trust-item" href="/results"><span class="trust-ico" aria-hidden="true">⏱</span><span>Every pick is timestamped before tip-off</span></a>
    <a class="trust-item" href="/results.csv"><span class="trust-ico" aria-hidden="true">⬇</span><span>Download the full results CSV — losses included</span></a>
    <a class="trust-item" href="/results#proof"><span class="trust-ico" aria-hidden="true">◎</span><span>Every NBA &amp; NFL pick is checked against the closing line (CLV)</span></a>
  </aside>`;
}

export function renderResultsPage(allViews, filters = { sport: "all", light: "green" }) {
  // Phase 2.1: the page covers the live sports (NBA, NFL, NHL). A paused sport's finished picks are still one link away
  // (?sport=<id>, kept for old record links) and always in the CSV, which has every pick.
  const views = PAUSED_LINKLESS.has(filters.sport) ? allViews : allViews.filter((v) => !PAUSED_LINKLESS.has(v.sport));
  const pausedRows = allViews.filter((v) => PAUSED_LINKLESS.has(v.sport) && !v.error).reduce((a, v) => a + (v.rows || []).length, 0);
  const allRows = views.flatMap((v) => (v.error ? [] : v.rows));
  const shown = filterResultRows(allRows, filters);
  const tAll = tally(allRows);
  const gAll = lightTally(allRows, "GREEN");
  const sAll = lightTally(allRows, "SUPER");
  const topW = gAll.w + sAll.w, topN = gAll.n + sAll.n;
  const uAll = unitsTally(allRows);
  const tShown = tally(shown);
  const listTitle = filters.light === "green"
    ? greenViewLabel(filters.sport)
    : filters.light === "all"
      ? "Every finished pick"
      : filters.light === "super"
        ? `${labelLong("SUPER")} tag`
      : `${filters.light[0].toUpperCase()}${filters.light.slice(1)} picks`;
  const sportLabel = filters.sport === "all" ? "all sports" : sportName(filters.sport);
  const lightNote = filters.light === "green"
    ? `Showing ${greenViewLabel(filters.sport)}. `
    : "";
  // Best value filter: list every Best value tag, but its record counts only Best value picks below the green range.
  const tRec = filters.light === "super" ? tally(shown.filter((r) => r.light === "SUPER")) : tShown;
  const superNote = filters.light === "super"
    ? `<p class="small muted bv-filter-note">Includes green picks tagged Best value. They count in the green record only; this record is Best value below the green range.</p>`
    : "";

  const overall = allRows.length ? `<section class="panel green-lead">
    <h2>Green results</h2>
    <p>If you are coming to us for predictions, the green results are the ones to focus on. Every pick still stays on the record, including orange and red.</p>
    <p class="record-hero green-hero"><b>${esc(wl(gAll.w, gAll.n))}</b> <span>green (${gAll.n ? pct(gAll.w / gAll.n) : "—"})</span></p>
    <p>Green picks, on each sport's own scale: <b>${esc(rateLine(gAll.w, gAll.n))}</b>.</p>
    ${uAll.priced_picks ? `<p class="units-line">Units, Green + Best value at posted price: <b class="${uAll.pnl_u >= 0 ? "pos" : "neg"}">${esc(unitsLine(uAll))}</b>.</p>` : ""}
    ${sAll.n ? `<p>${esc(labelLong("SUPER"))} below the green range (NBA only, where the bookmaker price beat our fair price): <b>${esc(rateLine(sAll.w, sAll.n))}</b>. Green + Best value: <b>${esc(rateLine(topW, topN))}</b>. A green pick that was also Best value counts once, as green.</p>` : ""}
    <p class="small">It is fair to add the green totals because each pick is already marked green on that sport's own cut-off — ${esc(greenSummary({ sports: views.filter((v) => !v.error && (v.rows || []).some((r) => isGreenLight(r.light))).map((v) => v.sport) }).replace(/; /g, ", "))} — not because those cut-offs are the same. <a href="/lights">How the lights work</a> · <a href="/how-it-works">How it works</a></p>
    <p class="small">All picks, every light: ${esc(rateLine(tAll.w, tAll.n))}. Units below are 1 unit per pick at the recorded posted price — a way to track the record, not a staking plan.</p>
  </section>` : `<section class="panel"><p>No finished picks yet.</p></section>`;

  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <span>Results</span></nav>
  <p class="eyebrow">// every sport · green first</p>
  <h1>Results</h1>
  <p>One results page for every sport we cover. Green leads, because that is the model's stronger calls. You can still open every pick, and the CSV always includes them all. These are the live, timestamped results only. Past-season tests are on the <a href="/backtest">backtest page</a>, kept separate, and the method is on <a href="/how-it-works">How it works</a>.</p>
  ${scoreboard(views)}
  ${overall}
  ${allRows.length ? discordCta("results") : ""}
  ${trustStrip()}
  ${allRows.length ? clvProofPanel(views) : ""}
  ${resultsGrowthChart(allRows, filters)}
  <section class="panel" id="picks">
    <div class="toolbar results-toolbar">
      <h2 class="grow">${esc(listTitle)} · ${esc(sportLabel)}</h2>
      <a class="csv-btn" href="/results.csv">Download CSV</a>
    </div>
    ${filterNav(filters)}
    ${pausedRows && !PAUSED_LINKLESS.has(filters.sport) ? `<p class="small muted">Finished picks from paused sports stay in the <a href="/results.csv">CSV</a>.</p>` : ""}
    <p>${lightNote}Showing <b>${tShown.n}</b> of ${tAll.n} finished pick${tAll.n === 1 ? "" : "s"}${tRec.n ? ` · ${tRec.w} of ${tRec.n} right (${pct(tRec.w / tRec.n)})${filters.light === "super" ? " below the green range" : ""}` : ""}.</p>
    ${superNote}
    ${tShown.n ? `<div class="tablewrap"><table class="record-picks">
      <thead><tr><th>Kick-off</th><th>Posted</th><th>Sport</th><th>Match</th><th>Pick</th><th class="n">Chance</th><th>Light</th><th>Result</th><th class="n">vs close</th></tr></thead>
      <tbody>${tShown.done.map((g) => `<tr>
        <td>${timeCell(g.start_utc)}</td>
        <td>${timeCell(g.posted_utc, g.posted_note)}</td>
        <td><a href="${esc(resultsHref({ sport: g.sport, light: filters.light }))}">${esc(sportName(g.sport))}</a></td>
        <td>${g.href && !PAUSED_LINKLESS.has(g.sport) ? `<a href="${esc(g.href)}">${esc(matchLabel(g))}</a>` : esc(matchLabel(g))}${g.extra ? `<br><small>${esc(g.extra)}</small>` : ""}</td>
        <td>${esc(g.pick)}</td>
        <td class="n">${chanceText(g.pick_p)}</td>
        <td>${g.light ? chip(g.light) + bvTag(g) : "—"}</td>
        <td>${resultCell(g)}</td>
        <td class="n">${closeCell(g)}</td>
      </tr>`).join("")}</tbody>
    </table></div>` : `<p>No picks in this view. <a href="${esc(resultsHref({ sport: filters.sport, light: "all" }))}">See all lights</a> or <a href="/results">all sports, green first</a>.</p>`}
  </section>
  <p class="note">Probabilities come from ProbaLab's own model. They are for entertainment, not advice. Posted times are shown when we have them; otherwise we say the pick was frozen at the start and do not invent a time.</p>`;

  const gPhrase = gAll.n ? `${gAll.w} of ${gAll.n} green picks` : "green results across every sport";
  return shell({
    title: "Results | ProbaLab",
    description: `ProbaLab results for the NBA, NFL and NHL, with green first: ${gPhrase}. Every finished pick stays on the record.`,
    path: "/results",
    body,
    jsonld: { "@context": "https://schema.org", "@type": "WebPage", name: "ProbaLab results", url: `${ORIGIN}/results` },
    signup: false,
  });
}

// Older name kept so existing imports keep working: the hub is now the single Results page.
export function renderRecordHub(views, filters) {
  return renderResultsPage(views, filters ?? { sport: "all", light: "green" });
}

export async function loadSportRecord(ctx, sport) {
  const name = sportName(sport);
  try {
    if (sport === "nba" || sport === "nfl") {
      const data = gamesOf(sport, await getFeed(ctx, sport));
      const rows = rowsFromFeed(sport, data);
      return { sport, name, rows, season: seasonLabel(sport, rows, data.season) };
    }
    if (sport === "nhl") {
      const [picks, pretip, grades, market] = await Promise.all([
        asset(ctx, "/data/nhl-picks.json", []),
        asset(ctx, "/data/nhl-pretip.json", {}),
        asset(ctx, "/data/nhl-grades.json", {}),
        asset(ctx, "/data/nhl-market.json", {}),
      ]);
      const rows = rowsFromNhl({ picks, pretip, grades, market });
      return { sport, name, rows, season: seasonLabel(sport, rows) };
    }
    if (sport === "epl" || sport === "championship") {
      const [picks, grades, market] = await Promise.all([
        asset(ctx, `/data/${sport}-picks.json`, []),
        asset(ctx, `/data/${sport}-grades.json`, {}),
        asset(ctx, `/data/${sport}-market.json`, {}),
      ]);
      const rows = rowsFromSoccer(sport, { picks, grades, market });
      return { sport, name, rows, season: seasonLabel(sport, rows) };
    }
    if (sport === "tennis") {
      const [picks, market] = await Promise.all([
        asset(ctx, "/data/tennis-picks.json", { matches: [] }),
        asset(ctx, "/data/tennis-market.json", {}),
      ]);
      const rows = rowsFromTennis({ picks, market });
      return { sport, name, rows, season: seasonLabel(sport, rows) };
    }
  } catch (e) {
    return { sport, name, rows: [], season: seasonLabel(sport, []), error: `We couldn't load the ${name} record just now. Please refresh in a minute.` };
  }
  return { sport, name, rows: [], season: "", error: "Unknown sport." };
}

export async function handleSportRecordRequest(ctx, sport) {
  const parts = [].concat(ctx.params.path ?? []).filter(Boolean);
  if (parts.length !== 1) return null;
  const p = parts[0];
  if (p === "record" || p === "results") return redirectToResults(ctx, { sport });
  if (p === "record.csv" || p === "results.csv") return redirectToResults(ctx, { csv: true });
  return null;
}

export function renderLightsPage() {
  const T = (s) => scaleText(s), C = (s) => sportCfg(s), P = (x) => Math.round(x * 100);
  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <span>How the lights work</span></nav>
  <p class="eyebrow">// lights · by sport</p>
  <h1>How the lights work</h1>
  <p>Every pick gets a coloured light so you can see, at a glance, how strongly the model rates its own call. The NBA, NFL and NHL are two-way sports (one team or the other wins), so they share one confidence scale: a 55% call is only a lean, and green starts at ${P(C("nba").green_min)}%.</p>
  <p>We do not move these cut-offs to chase a short run of results. A light tells you how confident the model was at the time, on that sport's own scale.</p>

  <section class="panel"><h2>NBA, NFL and NHL</h2>
    <div class="lights">
      <div><span>${chip("GREEN")}</span><p>${T("nba").GREEN}. One of our top picks, on confidence alone. In the NBA a green pick can also carry a small <span class="bv-tag">Best value</span> tag when the bookmaker price beats our fair price; it stays green and counts in the green record.</p></div>
      <div><span>${chip("SUPER")}</span><p>${esc(labelLong("SUPER"))}. NBA only, below the green range. This is a value flag, not a higher-confidence green. It marks a pick where the bookmaker price beats our fair price.</p></div>
      <div><span>${chip("ORANGE")}</span><p>A lean, ${T("nba").ORANGE}.</p></div>
      <div><span>${chip("RED")}</span><p>${T("nba").RED[0].toUpperCase()}${T("nba").RED.slice(1)}. Close to a coin flip.</p></div>
    </div>
    <p>Green, orange and red are about how likely the model thinks the pick is. Best value is different: an NBA pick only gets Best value when the model is at least ${P(bestValueMinP())}% on the side, that chance is at least 3 points above the sharp market's no-margin price, and the best Australian bookmaker price is at least 3% better than our fair price. Best value is an NBA pick where the bookmaker's price beats our fair price. Green comes first: a Best value pick at ${T("nba").GREEN} shows green with a Best value tag, and the Best value light is only used from ${P(bestValueMinP())}% up to the green cut-off. If key players are listed as uncertain, a value pick is held back: it keeps its normal confidence light — so a 63% pick stays orange — and we add a note that it would have been Best value except for those injuries. The NFL and NHL use the same ${P(C("nfl").green_min)} / ${P(C("nfl").orange_min)} confidence scale and do not have a Best value flag.</p>
    <p>In a 2025–26 test of 162 Best value games, the picks won 63% and beat the closing price by about +0.7%. Staking return was about break-even.</p>
  </section>

  <section class="panel"><h2>What a light is not</h2>
    <ul class="reading">
      <li>A light is not a staking plan, and the public record does not keep units.</li>
      <li>A green pick can still lose. A 70% call is meant to miss about three times in ten.</li>
      <li>Lights are assigned from the frozen pre-start chance. They are not changed after the result.</li>
    </ul>
    <p><a href="/results">Results for every sport →</a> · <a href="/how-it-works">How it works →</a> · <a href="/backtest">Backtest — not live results →</a> · <a href="/accuracy">Accuracy and calibration →</a></p>
  </section>`;
  return shell({
    title: "How the Lights Work | ProbaLab",
    description: "Why ProbaLab's green, orange and red lights work on the NBA, NFL and NHL: one confidence scale, plus the NBA Best value flag.",
    path: "/lights",
    body,
    jsonld: { "@context": "https://schema.org", "@type": "WebPage", name: "How the lights work", url: `${ORIGIN}/lights` },
  });
}

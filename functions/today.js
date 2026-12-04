// /today: every NBA, NFL and NHL game in the next ~24 hours (Sydney clock) as one market board (Phase 2.1, Dec 2026).
// Each game is a matchup card (functions/_shared/matchup-card.js): team shields, a radial win-chance gauge in the
// light colour, Fair · Market · edge in matching decimals, Injury watch as a one-line fold.
// NBA/NFL from the live feed; NHL from /data; market chances from /data/market-implied.json (built on the box from
// existing comparison CSVs, no new Odds API credits). Paused sports (EPL, Championship, tennis) are not on this
// board; their finished picks stay on /results. The pre-Phase-2.1 sections for them are in git history.
import { getFeed, gamesOf, shell, html, esc, asHead } from "./_shared/site.js";
import { gameLight, shownLight } from "./_shared/lights.js";
import { enrichGamesWithInjuries } from "./_shared/injury-enrich.js";
import { parseGameFilters, matchesLightFilter, sortGreenFirst, todayCachePlan, renderControlBar, emptyFilterMessage } from "./_shared/game-filters.js";
import {
  marketIndex, marketFor, marketPick, cardFromFeedGame, matchupCard, boardSection, lightsDisclosure, foundingBridge,
  dayLongAEDT, whenAEDT,
} from "./_shared/matchup-card.js";
import { injuryOf } from "./_shared/injury-warning.js";

const TZ = "Australia/Sydney";
const WINDOW_MS = 24 * 3600e3;
const NHLN = { ANA: "Anaheim Ducks", BOS: "Boston Bruins", BUF: "Buffalo Sabres", CGY: "Calgary Flames", CAR: "Carolina Hurricanes", CHI: "Chicago Blackhawks", COL: "Colorado Avalanche", CBJ: "Columbus Blue Jackets", DAL: "Dallas Stars", DET: "Detroit Red Wings", EDM: "Edmonton Oilers", FLA: "Florida Panthers", LAK: "Los Angeles Kings", MIN: "Minnesota Wild", MTL: "Montréal Canadiens", NSH: "Nashville Predators", NJD: "New Jersey Devils", NYI: "New York Islanders", NYR: "New York Rangers", OTT: "Ottawa Senators", PHI: "Philadelphia Flyers", PIT: "Pittsburgh Penguins", SJS: "San Jose Sharks", SEA: "Seattle Kraken", STL: "St. Louis Blues", TBL: "Tampa Bay Lightning", TOR: "Toronto Maple Leafs", UTA: "Utah Mammoth", VAN: "Vancouver Canucks", VGK: "Vegas Golden Knights", WSH: "Washington Capitals", WPG: "Winnipeg Jets" };
export const TODAY_SPORTS = [["nba", "NBA"], ["nfl", "NFL"], ["nhl", "NHL"]];
// Kept for older imports: the sports this board leaves out.
export const PAUSED_TODAY = new Set(["epl", "championship", "tennis"]);

const asset = (ctx, p, d) => ctx.env.ASSETS.fetch(new URL(p, ctx.request.url)).then((r) => (r.ok ? r.json() : d)).catch(() => d);
const inWindow = (iso, now) => {
  const t = new Date(iso).getTime();
  return t >= now - 2 * 3600e3 && t <= now + WINDOW_MS;
};

function heldNoteOf(g) {
  const d = g.detail && typeof g.detail === "object" ? g.detail : {};
  const raw = g.case_against ?? g.held_note ?? g.hold_note ?? d.case_against ?? d.held_note ?? d.hold_note;
  const s = raw == null ? "" : String(raw).trim();
  return s || "";
}

/** "Saturday 5 December", or "Sat 5 Dec – Sun 6 Dec" when the window crosses midnight. */
function dayRange(cards) {
  if (!cards.length) return "";
  const days = [...new Set(cards.map((c) => dayLongAEDT(c.start)))];
  if (days.length === 1) return days[0];
  const short = (s) => s.replace(/^(\w{3})\w*/, "$1").replace(/ (\w{3})\w*$/, " $1");
  return `${short(days[0])} – ${short(days[days.length - 1])}`;
}

async function loadFeedSport(ctx, sport, market, now) {
  const data = gamesOf(sport, await getFeed(ctx, sport));
  try { await enrichGamesWithInjuries(ctx, sport, data.games); } catch (e) {}
  return data.games
    .filter((g) => g.status !== "post" && inWindow(g.start_utc, now))
    .sort((a, b) => a.start_utc.localeCompare(b.start_utc))
    .map((g) => ({ ...cardFromFeedGame(g, market), when: whenAEDT(g.start_utc), held: heldNoteOf(g), start_utc: g.start_utc, best_value: !!g.best_value }));
}

async function loadNhl(ctx, market, now) {
  const [raw, snap] = await Promise.all([asset(ctx, "/data/nhl-picks.json", []), asset(ctx, "/data/nhl-pretip.json", {})]);
  const SN = snap?.games ?? {};
  const gs = (Array.isArray(raw) ? raw : raw.games ?? []).map((g) => {
    const id = String(g.game_id ?? g.id);
    const pc = (v) => (v == null ? null : Number(v) > 1 ? Number(v) / 100 : Number(v));
    const ph = pc(g.p_home ?? g.home_pct), pa = pc(g.p_away ?? g.away_pct), sn = SN[id];
    const pickHome = sn ? sn.pick === g.home : g.pick === "home" || g.pick === g.home;
    const p = sn ? Number(sn.pick_p) : pickHome ? ph : pa;
    const start = g.start_utc ?? g.puck_drop_utc ?? g.date;
    return {
      id, game_id: id, start_utc: start, home: g.home, away: g.away, p,
      home_name: NHLN[g.home] ?? g.home, away_name: NHLN[g.away] ?? g.away,
      pickSide: pickHome ? "home" : "away",
      light: sn?.light ? shownLight("nhl", sn.light, p) : gameLight("nhl", p),
      status: "pre",
      done: (sn && typeof sn.won === "boolean") || g.status === "post" || new Date(start).getTime() < now - 3 * 3600e3,
    };
  });
  const upcoming = gs.filter((g) => !g.done && inWindow(g.start_utc, now)).sort((a, b) => a.start_utc.localeCompare(b.start_utc));
  try { await enrichGamesWithInjuries(ctx, "nhl", upcoming); } catch (e) {}
  return upcoming.map((g) => {
    const inj = injuryOf(g);
    return {
      sport: "nhl", id: g.id, href: `/nhl/app#game-${g.id}`, start: g.start_utc, start_utc: g.start_utc, when: whenAEDT(g.start_utc),
      away: { code: g.away, name: g.away_name }, home: { code: g.home, name: g.home_name },
      pick: g.pickSide, p: g.p, light: g.light, bestValue: false, best_value: false,
      marketP: marketPick(marketFor(market, "nhl", g), g.pickSide), showMarket: market.fresh,
      injury: inj ? inj.note : "",
    };
  });
}

export async function onRequestGet(ctx) {
  const now = Date.now();
  const filters = parseGameFilters(ctx.request.url);
  const market = marketIndex(await asset(ctx, "/data/market-implied.json", { games: [] }), now);

  const loaded = await Promise.all(TODAY_SPORTS.map(async ([id, name]) => {
    try {
      const cards = id === "nhl" ? await loadNhl(ctx, market, now) : await loadFeedSport(ctx, id, market, now);
      return { id, name, cards };
    } catch (e) {
      return { id, name, cards: [], error: true };
    }
  }));

  const total = loaded.reduce((a, s) => a + s.cards.length, 0);
  const counts = { all: 0 };
  for (const s of loaded) {
    counts[s.id] = s.error ? null : s.cards.filter((c) => matchesLightFilter(c, filters.light)).length;
    counts.all += counts[s.id] || 0;
  }

  let shown = 0;
  const blocks = [];
  for (const s of loaded) {
    if (filters.sport !== "all" && filters.sport !== s.id) continue;
    const more = `<a href="/${s.id}">All ${esc(s.name)} →</a>`;
    if (s.error) {
      blocks.push(boardSection({ id: s.id, title: s.name, more, cards: [], empty: `We couldn't load ${esc(s.name)} games just now. Please refresh in a minute.` }));
      continue;
    }
    let cards = s.cards.filter((c) => matchesLightFilter(c, filters.light));
    if (filters.light === "all") cards = sortGreenFirst(cards);
    shown += cards.length;
    if (!cards.length && filters.sport === "all") continue; // the all-sports board only lists sports with games in this view
    blocks.push(boardSection({
      id: s.id, title: s.name, day: dayRange(cards), more, cards: cards.map(matchupCard),
      empty: s.cards.length ? `No ${esc(s.name)} picks at this light in the next 24 hours. <a href="/today?sport=${s.id}&amp;light=all">All lights →</a>` : `No ${esc(s.name)} games in the next 24 hours.`,
    }));
  }

  const countLine = total
    ? `${total} game${total === 1 ? "" : "s"} in the next 24 hours · ${shown} shown`
    : "No games in the next 24 hours";
  const bar = renderControlBar(filters, { basePath: "/today", counts, howHtml: lightsDisclosure(filters.sport) });
  const board = blocks.length ? blocks.join("\n") : emptyFilterMessage(filters, { basePath: "/today" });

  const asOf = market.generated
    ? new Intl.DateTimeFormat("en-AU", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZoneName: "short" }).format(new Date(market.generated))
    : "";
  const foot = !market.generated
    ? "Market prices appear once the on-file comparison is synced."
    : market.fresh
      ? `Market prices as of ${esc(asOf)}, from prices already on file (no live book lookup).`
      : `Market prices hidden: the on-file odds (${esc(asOf)}) are older than 24 hours.`;

  const body = `<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> › <span>Today's games</span></nav>
  <div class="board-head"><h1>Today's games</h1><p class="board-count">${esc(countLine)}</p></div>
  ${bar}
  ${board}
  <p class="board-foot">${foot}${market.gaps?.length ? ` Gaps: ${esc(market.gaps.join("; "))}.` : ""} Times are Sydney time.</p>
  ${foundingBridge()}
  <p class="note">Probabilities come from ProbaLab's own model. They are for entertainment, not advice.</p>`;

  return html(shell({
    title: "Today's Predictions: NBA, NFL & NHL | ProbaLab",
    description: "Win chances, fair prices and the market edge for every NBA, NFL and NHL game starting in the next 24 hours.",
    path: "/today",
    body,
  }), 200, todayCachePlan(ctx.request.url).ttl); // default view: short shared cache; a filtered view: no-cache, always fresh
}

export const onRequestHead = (ctx) => asHead(onRequestGet, ctx);

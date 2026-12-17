/* Unit-only view model. Never mutates the source snapshot. */
(function (root) {
  const number = (v) => v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
  // Green first (lights.json). SUPER is the internal key for Best value; it is never shown as a word.
  const colours = ['GREEN', 'SUPER', 'ORANGE', 'RED', 'UNRATED'];
  const SPORT_KEY = { NBA: 'nba', NFL: 'nfl', NHL: 'nhl', EPL: 'epl', CHAMP: 'championship', TENNIS: 'tennis' };
  function lightsApi() {
    if (root && root.PLLights) return root.PLLights;
    try { return typeof require === 'function' ? require('./lights.js') : null; } catch (_) { return null; }
  }
  /** The light the desk shows for a tip, green first: a stored Best value (SUPER) tip whose chance is in the sport's
   *  green range shows GREEN with a Best value tag (older tips were stored as SUPER at 65%+, e.g. LAL 68.7% on 7 Nov).
   *  A newer export's best_value: true on a green tip also gets the tag. Display only: the stored light, results and
   *  rule flags (QUALIFIES uses the stored light) are unchanged. -> { light, bestValue } */
  function displayLight(r) {
    const raw = String((r && r.light) || '').toUpperCase() || null;
    const L = lightsApi();
    const sp = SPORT_KEY[String((r && r.sport) || '').toUpperCase()];
    const p = number(r && (r.win_pct != null ? r.win_pct : r.pick_p));
    let light = raw;
    if (raw === 'SUPER' && L && sp && p != null && L.bestValueSports().indexOf(sp) >= 0 && L.gameLight(sp, p) === 'GREEN') light = 'GREEN';
    // the same Best value rule as the site (NBA only, 60%+ shown); without a chance on file a stored SUPER keeps its tag
    const bestValue = L && sp && p != null ? L.bestValueTag(sp, raw, p, !!(r && r.best_value === true)) : raw === 'SUPER';
    return { light, bestValue };
  }
  const isMulti = (r) => !!(r && (r.is_multi || String(r.tag || '').toUpperCase() === 'MULTI' || String(r.market || '').toLowerCase() === 'multi'));
  const legKey = (game, selection) => (String(game || '').trim().toUpperCase() + '\0' + String(selection || '').trim().toUpperCase());
  let johnLegLights = Object.create(null);
  function bindJohnDocument(doc) {
    const lights = Object.create(null);
    for (const src of ['pl_results', 'today', 'results', 'open_bets']) {
      for (const r of (doc && doc[src]) || []) {
        if (isMulti(r) || String(r.tag || '').toUpperCase() === 'CL') continue;
        const k = legKey(r.game, r.selection);
        const light = String(r.light_at_placement || r.light || '').toUpperCase();
        if (k !== '\0' && light && colours.includes(light) && !lights[k]) lights[k] = light;
      }
    }
    johnLegLights = lights;
  }
  function allGreenLegs(r) {
    if (r && r.all_green_legs) return true;
    const legs = (r && r.legs) || [];
    return !!legs.length && legs.every((l) => johnLegLights[legKey(l.game, l.selection)] === 'GREEN');
  }
  const colour = (r) => {
    const lit = String(displayLight(r).light || '').toUpperCase();
    if (colours.includes(lit)) return lit;
    if (isMulti(r) && allGreenLegs(r)) return 'GREEN';
    return 'UNRATED';
  };
  const settled = (r) => ['W', 'L', 'T', 'void'].includes(r.result);
  const isSniperLay = (r) => {
    if (!String((r && r.selection) || '').trim().toUpperCase().startsWith('LAY ')) return false;
    const tag = String((r && r.tag) || '').toUpperCase();
    const system = String((r && r.system) || '').toLowerCase();
    return tag === 'CL' || system.includes('sniper') || system.includes('closing line');
  };
  const valid = (r) => {
    const game = String(r.game || '').trim();
    const sel = String(r.selection || '').trim();
    // Taken bets (with a bet_id) still count when the selection is a raw runner id or the game is TBC.
    if (String(r.bet_id || '').trim() && (game || sel)) return true;
    return !!game && !!sel && !/^\d+$/.test(sel);
  };
  // John's desk: hide Closing Line (Sniper) bets. Sniper desk uses visibleFor('sniper', …).
  const visible = (r) => String(r.tag || '').toUpperCase() !== 'CL' && valid(r);
  function visibleFor(tipster, r) {
    const t = String(tipster || 'john').toLowerCase();
    if (t === 'sniper' || t === 'probalab' || t === 'nfl-weather' || t === 'nfl-totals' || t === 'nba-price-gap' || t === 'nhl-value') return valid(r);
    return visible(r);
  }
  function day(value) {
    if (!value) return '';
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('en-CA', {timeZone: 'Australia/Sydney', year:'numeric', month:'2-digit', day:'2-digit'}).format(d);
  }
  const date = (r) => day(r.settled_utc || r.settled_at || r.kickoff_utc || r.tipoff_utc || r.placed_utc) || r.game_date || '';
  function pnl(r) {
    // Historical zero placeholders must not masquerade as known returns.
    if (number(r.units) == null) return null;
    // Sniper lays are paper 1u on the backer's stake: win +1u, not +(price-1).
    if (isSniperLay(r) && settled(r)) {
      if (r.result === 'void' || r.result === 'T') return 0;
      if (r.result === 'W') return 1;
      const odds = number(r.price_taken);
      return r.result === 'L' && odds != null && odds > 1 ? -(odds - 1) : null;
    }
    const actual = number(r.pnl_units);
    if (actual != null) return actual;
    if (r.result === 'L') return -number(r.units);
    if (r.result === 'void' || r.result === 'T') return 0;
    const odds = number(r.price_taken);
    return r.result === 'W' && odds != null && odds > 1 ? number(r.units) * (odds - 1) : null;
  }
  function stats(rows) {
    const done = rows.filter(settled), covered = done.filter(r => pnl(r) != null);
    const wins = done.filter(r => r.result === 'W').length, losses = done.filter(r => r.result === 'L').length;
    const units = covered.length ? covered.reduce((s,r) => s + pnl(r), 0) : null;
    const stakes = covered.reduce((s,r) => s + number(r.units), 0);
    return {bets:done.length, wins, losses, win_pct:wins + losses ? wins/(wins+losses) : null, units, roi:stakes > 0 ? units/stakes : null, covered:covered.length};
  }
  // Rows behind a desk's headline record (Summary tab): the same visibility, colour, sport and date filters the page applies.
  // The page and the CSV download both use this, so the CSV TOTAL always equals the headline.
  // f = { colours: [...], sports: [...], allSports: bool, from: 'YYYY-MM-DD', to: 'YYYY-MM-DD' }
  function deskRows(tipster, rows, f) {
    const t = canonicalDeskId(tipster), cs = new Set((f && f.colours) || colours), sp = new Set((f && f.sports) || []);
    const from = (f && f.from) || '', to = (f && f.to) || '', allSports = !!(f && f.allSports);
    return (rows || []).filter((r) => {
      if (!visibleFor(t, r)) return false;
      if (t !== 'nfl-weather' && !cs.has(colour(r))) return false;
      const d = date(r);
      if ((from && !(d && d >= from)) || (to && !(d && d <= to))) return false;
      return allSports || sp.has(r.sport);
    });
  }
  const fmtUnits = (x) => {
    if (number(x) == null) return '—';
    const n = Number(x);
    return (n > 0 ? '+' : '') + n.toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1') + 'u';
  };
  const fmtPct = (x) => (number(x) == null ? '—' : (Number(x) * 100).toFixed(1).replace(/\.0$/, '') + '%');
  // ProbaLab desk: the muted line under the headline for games left out of the units (no bookmaker price on file).
  // '' when there are none or the snapshot has no count.
  function unpricedLine(count) {
    const n = number(count);
    if (!n || n <= 0) return '';
    return n + (n === 1 ? ' game' : ' games') + ' with no bookmaker price on file ' + (n === 1 ? 'is' : 'are') + ' left out of the units.';
  }
  // Headline record exactly as the page prints it.
  function headline(rows) {
    const st = stats(rows);
    return { settled: String(st.bets), wl: st.wins + '–' + st.losses, units: fmtUnits(st.units), roi: fmtPct(st.roi) };
  }
  const csvCell = (v) => { const t = v == null ? '' : String(v); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  // CSV of the given rows (oldest first) plus a final TOTAL row built from the same rows: settled, W-L, net units, ROI.
  function toCsv(rows) {
    const head = ['date', 'sport', 'game', 'pick', 'light', 'price', 'stake_units', 'result', 'pnl_units'];
    const body = (rows || []).slice().sort((a, b) => String(date(a)).localeCompare(String(date(b))) || String(a.placed_utc || '').localeCompare(String(b.placed_utc || '')))
      .map((r) => [date(r), r.sport, r.game, r.selection, colour(r) === 'UNRATED' ? 'Off-pick' : colour(r), r.price_taken, r.units, r.result || 'open', pnl(r)]);
    const h = headline(rows);
    const total = ['TOTAL', 'settled ' + h.settled, 'W-L ' + h.wl.replace('–', '-'), 'net units ' + h.units, 'ROI ' + h.roi, '', '', '', ''];
    return [head, ...body, total].map((x) => x.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }
  // e.g. "John's Tips" + 2026-11-13 -> johns-tips_2026-11-13.csv
  function csvFilename(name, ymd) {
    const slug = String(name || 'desk').toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    return slug + '_' + ymd + '.csv';
  }
  function series(rows) {
    const daily = new Map();
    rows.filter(settled).forEach(r => {const d=date(r), p=pnl(r); if(d && p != null) daily.set(d,(daily.get(d)||0)+p);});
    let total=0;
    return [...daily].sort(([a],[b])=>a.localeCompare(b)).map(([d,p])=>({date:d, units:(total+=p)}));
  }
  const TIPSTERS = {
    john: {
      id: 'john',
      name: "John's Tips",
      shortLabel: 'Tips',
      focus: '',
      pitch: 'Sports betting with laser-focused, data-driven analysis.',
      blurb: 'Sports betting with laser-focused, data-driven analysis.',
      countNote: '',
      openNote: 'Tips already placed, awaiting settlement — not tips to make.',
    },
    sniper: {
      id: 'sniper',
      name: 'Closing Line Sniper',
      shortLabel: 'Tips',
      focus: '',
      pitch: 'Flat 1u head-to-head value backs: 65%+ model chance in NBA, NFL & NHL, with at least a 3-point model edge.',
      blurb: 'Flat 1u head-to-head value backs: 65%+ model chance in NBA, NFL & NHL, with at least a 3-point model edge. Every sent tip counts, including ones John did not take.',
      countNote: 'Every Closing Line tip that was sent counts here, including tips John did not take. This is the system’s public record.',
      openNote: 'Sent Closing Line tips still open (or awaiting tip-off), including tips John did not take.',
    },
    probalab: {
      id: 'probalab',
      name: 'ProbaLab Members',
      shortLabel: 'Tips',
      focus: 'NBA, NFL & NHL',
      // 18 Dec 2026: graded at real bookmaker odds (price_taken = graded_price). No price floor in any copy.
      pitch: 'Qualified ProbaLab picks across NBA, NFL, and NHL, graded at real Australian bookmaker odds.',
      blurb: 'Qualified ProbaLab picks across NBA, NFL, and NHL, graded at real Australian bookmaker odds.',
      countNote: 'Every settled pick counts, wins and losses both, 1 unit each at real bookmaker odds. Games with no price on file are left out of the units and listed.',
      openNote: 'Green and Best value site picks awaiting tip-off or settlement.',
    },
    'nfl-weather': {
      id: 'nfl-weather',
      name: 'NFL Totals',
      shortLabel: 'Tips',
      focus: 'Unders only · early sample',
      pitch: 'NFL game totals, flat 1u.',
      blurb: 'NFL game totals, unders only. A beta desk on an early, small sample. Flat 1 unit.',
      countNote: 'Every tip is recorded as it is sent — no backfill. Flat 1u.',
      openNote: 'Tips appear here in the last 4 hours before kickoff. Until then they stay on Upcoming.',
    },
    'nba-price-gap': {
      id: 'nba-price-gap',
      name: 'NBA Price Gap',
      shortLabel: 'Price Gap',
      focus: 'NBA moneylines',
      pitch: "Doesn't try to pick the winner. It treats Pinnacle as the best read on each team's chance, and flags when an Australian book is still offering a better price, usually on the underdog.",
      blurb: "NBA moneylines where an Australian book still beats Pinnacle's fair read — usually the underdog. Flat 1 unit.",
      countNote: 'Flat 1 unit at the alerted price. Favourites (Pinnacle fair chance 50% or higher) are tagged separately from underdogs.',
      openNote: 'Qualified price-gap alerts. They show here as soon as they qualify.',
    },
    'nhl-value': {
      id: 'nhl-value',
      name: 'NHL Value',
      shortLabel: 'NHL Value',
      focus: 'NHL moneylines',
      pitch: "Doesn't just pick the favourite. It takes ProbaLab NHL v3's win chance for each team, sets a minimum price of 1.06 ÷ chance, and flags when the best Australian book is still at or above that price. At most one side per game.",
      blurb: "NHL moneylines at or above ProbaLab's model fair price (minimum 1.06 ÷ chance). At most one side per game. Flat 1 unit.",
      countNote: 'Flat 1 unit per tip, wins and losses both.',
      openNote: 'Qualified NHL Value alerts only. Empty until the scanner publishes them.',
    },
  };
  // Upcoming window: games inside the next `windowMs` when any exist, otherwise the next slate of the same length.
  function comingWindow(games, now, windowMs) {
    const startOf = (g) => Date.parse(g.start_utc || g.start || g.date || g.kickoff_utc || '');
    const future = (games || []).filter((g) => {
      if (String(g.status || '').toLowerCase() === 'post') return false;
      const t = startOf(g);
      return Number.isFinite(t) && t > now;
    }).sort((a, b) => startOf(a) - startOf(b));
    const soon = future.filter((g) => startOf(g) <= now + windowMs);
    if (soon.length || !future.length) return { games: soon, limited: true };
    const first = startOf(future[0]);
    return { games: future.filter((g) => startOf(g) <= first + windowMs), limited: false };
  }
  // Visibility: members see MEMBER_DESKS only. OWNER_ONLY_DESKS stay on for John.
  // Move a desk id from OWNER_ONLY_DESKS into MEMBER_DESKS to show it to members again.
  // 29 Nov 2026: NFL Totals is a member desk (same as functions/_shared/members-desks.js and Supabase RLS).
  // 13 Dec 2026: one members system (ProbaLab Members). The retired desks stay owner-only (= members-desks.js).
  const MEMBER_DESKS = ['probalab'];
  const OWNER_ONLY_DESKS = ['john', 'sniper', 'nfl-weather', 'nhl-value', 'nba-price-gap'];
  const OWNER_EMAILS = ['jwcobley@gmail.com'];
  function canonicalDeskId(id) {
    const t = String(id || 'john').toLowerCase();
    return t === 'nfl-totals' ? 'nfl-weather' : t;
  }
  function isOwnerOnlyDesk(id) { return OWNER_ONLY_DESKS.includes(canonicalDeskId(id)); }
  function isMemberDesk(id) { return MEMBER_DESKS.includes(canonicalDeskId(id)); }
  function isOwnerEmail(email) { return OWNER_EMAILS.includes(String(email || '').trim().toLowerCase()); }
  function isOwnerAccount(email, role) {
    const r = String(role || '').trim().toLowerCase();
    return isOwnerEmail(email) || r === 'owner' || r === 'admin';
  }
  function canViewDesk(id, isOwner) {
    const t = canonicalDeskId(id);
    if (isMemberDesk(t)) return true;
    return !!(isOwner && isOwnerOnlyDesk(t));
  }
  function desksFor(isOwner) {
    return isOwner ? MEMBER_DESKS.concat(OWNER_ONLY_DESKS) : MEMBER_DESKS.slice();
  }
  function tipsterMeta(id) {
    return TIPSTERS[canonicalDeskId(id)] || TIPSTERS.john;
  }
  const api = {number, colours, colour, displayLight, settled, valid, visible, visibleFor, day, date, pnl, stats, series, bindJohnDocument, tipsterMeta, deskRows, headline, unpricedLine, toCsv, csvFilename, fmtUnits, fmtPct, TIPSTERS, comingWindow, MEMBER_DESKS, OWNER_ONLY_DESKS, OWNER_EMAILS, canonicalDeskId, isOwnerOnlyDesk, isMemberDesk, isOwnerEmail, isOwnerAccount, canViewDesk, desksFor};
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  root.TipsModel=api;
})(typeof window !== 'undefined' ? window : globalThis);

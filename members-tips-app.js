/* Private tips desk client. Units only. Logged-out users go to /members. */
(function () {
  const SB_URL = "https://zwdpsereqicvzbtfrrnd.supabase.co";
  const SB_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp3ZHBzZXJlcWljdnpidGZycm5kIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIwNDM4MjYsImV4cCI6MjEwNzYxOTgyNn0.c19K-qMceIR0Jp2HpyO_FCL3rE2AWcP_YbGcYi-8iBg";
  window.__SB_ANON = SB_ANON;
  const M = window.TipsModel;
  const selectedColours = new Set(M.colours);
  // Sport codes in the snapshot -> label shown on the desk (CHAMP = EFL Championship, added 7 Nov 2026; TENNIS = ATP/WTA, added 10 Nov 2026)
  const SPORT_LABEL = { CHAMP: "Championship", TENNIS: "Tennis" };
  const sportLabel = (s) => SPORT_LABEL[String(s || "").toUpperCase()] || s || "";
  function resolveTipster() {
    const root = document.querySelector(".tips-app[data-tipster]");
    if (root && root.dataset.tipster) return String(root.dataset.tipster).toLowerCase();
    const m = location.pathname.match(/\/members\/tips\/([^\/?#]+)/);
    if (m) return String(m[1]).toLowerCase();
    const q = new URLSearchParams(location.search).get("tipster");
    return String(q || "probalab").toLowerCase();
  }
  const tipsterId = resolveTipster();
  // 18 Dec 2026: ProbaLab Members is the only desk (owner included). Any other desk id goes back to /members
  // (the server route already 301s retired desks; this is the defensive guard).
  if (tipsterId !== "probalab") { location.replace("/members"); return; }
  const tipster = M.tipsterMeta(tipsterId);
  // 18 Dec 2026: the ProbaLab desk covers NBA, NFL & NHL only.
  const sports = ["NBA", "NFL", "NHL"];
  const summarySports = new Set(sports);
  let sb, data = null, tipsterData = null, tab = "today";
  const $ = (id) => document.getElementById(id);
  const fmtPct = M.fmtPct;
  const fmtOdds = (x) => (M.number(x) == null ? "—" : '<span class="odds" data-dec="' + Number(x) + '">' + Number(x).toFixed(2) + "</span>");
  const fmtU = M.fmtUnits;
  const clsU = (x) => (x == null ? "" : Number(x) > 0 ? "pos" : Number(x) < 0 ? "neg" : "");
  // Light names from /lights.json (via /lights.js); MULTI and Off-pick are desk tags, not lights.
  const LT = window.PLLights;
  const lightName = (l) => (l === "UNRATED" ? "Off-pick" : LT && LT.norm(l) ? LT.labelLong(l) : l);
  const chip = (l) => (l ? '<span class="chip ' + esc(l) + '">' + esc(lightName(l)) + "</span>" : "—");
  // Green first: a 65%+ NBA Best value tip shows Green plus a small Best value tag (display only, see TipsModel.displayLight).
  const lightCell = (r) => {
    const d = M.displayLight(r);
    return chip(d.light) + (d.light === "GREEN" && d.bestValue ? ' <span class="bv-tag" title="Also Best value: the price beat our fair price. Counted as green.">Best value</span>' : "");
  };
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const dash = (v) => (v == null || v === "" ? "—" : esc(v));
  // Same rule as the live site's Important note (index.html hasNote/qbLine/nbaLine).
  const QB_OUT = /out|doubtful|injured reserve|suspend/i, QB_Q = /questionable/i, NBA_UNSURE = /questionable|doubtful/i;
  let feedById = {};
  function injuryText(sport, pickId) {
    const g = feedById[(String(pickId || "").match(/(\d+)$/) || [])[1]];
    const d = g && g.detail; if (!d || !g.pick || g.status === "post") return "";
    if (String(sport).toUpperCase() === "NFL") {
      return [[g.away, d.qb_away, d.qb_flag_away], [g.home, d.qb_home, d.qb_flag_home]].filter(([, q, f]) => f || QB_OUT.test((q && q.status) || "") || QB_Q.test((q && q.status) || ""))
        .map(([t, q, f]) => t + " QB " + ((q && q.name) || "unknown") + (q && q.status ? " (" + q.status + ")" : f ? " (starter flagged)" : "")).join("; ");
    }
    return [[g.away, d.missing_away], [g.home, d.missing_home]].flatMap(([t, xs]) => (xs || []).filter((m) => NBA_UNSURE.test(m.status || "") && Number(m.min || 0) >= 20)
      .map((m) => t + " " + m.player + " (" + m.status + ", " + Math.round(m.min) + " min)")).join("; ");
  }
  const warnTag = (r) => { const t = injuryText(r.sport, r.pick_id); return t ? '<span class="badge warn" title="' + esc(t) + '">⚠️ ' + esc(t) + "</span>" : ""; };
  function betFlags(r) {
    return r.result === "open" || r.result == null ? warnTag(r) : "";
  }
  async function loadInjuries() {
    for (const sp of ["nba", "nfl"]) {
      try { const f = await (await fetch("/api/feed?sport=" + sp)).json(); (f.games || []).forEach((g) => { feedById[String(g.game_id)] = g; }); } catch (_) {}
    }
  }
  const CODES = {"Atlanta Hawks": "ATL", "Boston Celtics": "BOS", "Brooklyn Nets": "BKN", "Charlotte Hornets": "CHA", "Chicago Bulls": "CHI", "Cleveland Cavaliers": "CLE", "Dallas Mavericks": "DAL", "Denver Nuggets": "DEN", "Detroit Pistons": "DET", "Golden State Warriors": "GSW", "Houston Rockets": "HOU", "Indiana Pacers": "IND", "LA Clippers": "LAC", "Los Angeles Clippers": "LAC", "Los Angeles Lakers": "LAL", "Memphis Grizzlies": "MEM", "Miami Heat": "MIA", "Milwaukee Bucks": "MIL", "Minnesota Timberwolves": "MIN", "New Orleans Pelicans": "NOP", "New York Knicks": "NYK", "Oklahoma City Thunder": "OKC", "Orlando Magic": "ORL", "Philadelphia 76ers": "PHI", "Phoenix Suns": "PHX", "Portland Trail Blazers": "POR", "Sacramento Kings": "SAC", "San Antonio Spurs": "SAS", "Toronto Raptors": "TOR", "Utah Jazz": "UTA", "Washington Wizards": "WAS", "Anaheim Ducks": "ANA", "Boston Bruins": "BOS", "Buffalo Sabres": "BUF", "Calgary Flames": "CGY", "Carolina Hurricanes": "CAR", "Chicago Blackhawks": "CHI", "Colorado Avalanche": "COL", "Columbus Blue Jackets": "CBJ", "Dallas Stars": "DAL", "Detroit Red Wings": "DET", "Edmonton Oilers": "EDM", "Florida Panthers": "FLA", "Los Angeles Kings": "LAK", "Minnesota Wild": "MIN", "Montreal Canadiens": "MTL", "Montr\u00e9al Canadiens": "MTL", "Nashville Predators": "NSH", "New Jersey Devils": "NJD", "New York Islanders": "NYI", "New York Rangers": "NYR", "Ottawa Senators": "OTT", "Philadelphia Flyers": "PHI", "Pittsburgh Penguins": "PIT", "San Jose Sharks": "SJS", "Seattle Kraken": "SEA", "St. Louis Blues": "STL", "St Louis Blues": "STL", "Tampa Bay Lightning": "TBL", "Toronto Maple Leafs": "TOR", "Utah Mammoth": "UTA", "Utah Hockey Club": "UTA", "Vancouver Canucks": "VAN", "Vegas Golden Knights": "VGK", "Washington Capitals": "WSH", "Winnipeg Jets": "WPG"};
  const short = (x) => String(x || "").split(" @ ").map((t) => CODES[t.trim()] || t.trim()).join(" @ ");
  const shortSel = (x) => CODES[String(x || "").trim()] || x;
  const dateTime = (v) => v && !Number.isNaN(new Date(v).getTime()) ? new Intl.DateTimeFormat('en-AU', {timeZone:'Australia/Sydney', day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit', timeZoneName:'short'}).format(new Date(v)) : "—";
  function colourControls() {
    $("colourFilters").innerHTML = M.colours.map(c => '<button type="button" class="chip '+c+'" aria-pressed="'+selectedColours.has(c)+'" data-colour="'+c+'">'+esc(lightName(c))+'</button>').join('');
    document.querySelectorAll('[data-colour]').forEach(b => b.addEventListener('click', () => {
      const c=b.dataset.colour; selectedColours.has(c) ? selectedColours.delete(c) : selectedColours.add(c);
      colourControls(); renderAll();
    }));
  }
  function inRange(r) {
    const d=M.date(r), from=$("fFrom").value, to=$("fTo").value;
    return (!from || (d && d>=from)) && (!to || (d && d<=to));
  }
  function filtered(rows, summary=false) {
    // Summary (headline record, chart, CSV): one shared rule in the model, so the CSV TOTAL always equals the headline.
    if (summary) return M.deskRows(tipsterId, rows, { colours: [...selectedColours], sports: [...summarySports], allSports: summarySports.size === sports.length, from: $("fFrom").value, to: $("fTo").value });
    return rows.filter(r => M.visibleFor(tipsterId, r) && selectedColours.has(M.colour(r)) && inRange(r)
      && (!$("fSport").value || r.sport===$("fSport").value));
  }
  function statsHtml(title, rows) {
    const st=M.stats(rows);
    return '<div class="stat-card"><h3>'+esc(title)+'</h3><dl class="stat-grid">'
      +'<div><dt>Settled</dt><dd>'+st.bets+'</dd></div><div><dt>W–L</dt><dd>'+st.wins+'–'+st.losses+'</dd></div>'
      +'<div><dt>Win %</dt><dd>'+fmtPct(st.win_pct)+'</dd></div><div><dt>Net units</dt><dd class="'+clsU(st.units)+'">'+fmtU(st.units)+'</dd></div>'
      +'<div><dt>ROI</dt><dd>'+fmtPct(st.roi)+'</dd></div></dl><p class="note">Units/ROI coverage: '+st.covered+'/'+st.bets+' settled.</p></div>';
  }
  function chartHtml(rows) {
    const a=M.series(rows), dates=a.map(p=>p.date);
    if(!dates.length) return '<p class="muted">No dated, unit-covered results for this selection yet.</p>';
    const W=800,H=380,L=58,R=78,T=22,B=48;
    const start=Date.parse(dates[0]), end=Date.parse(dates[dates.length-1]);
    const vals=[0,...a.map(p=>p.units)];
    const span=Math.max(1,Math.max(...vals)-Math.min(...vals));
    const step=[1,2,5,10,20,50].find(st=>span/st<=8)||100;
    const low=Math.floor(Math.min(...vals)/step)*step, high=Math.ceil(Math.max(...vals)/step)*step||step;
    const x=d=>L+(Date.parse(d)-start)/Math.max(86400000,end-start)*(W-L-R);
    const y=v=>T+(high-v)/Math.max(step,high-low)*(H-T-B);
    const dfmt=d=>new Intl.DateTimeFormat('en-AU',{day:'2-digit',month:'short',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
    const fu=v=>(v>0?'+':'')+(Math.round(v*100)/100)+'u';
    const pa=a.map(q=>[x(q.date), y(q.units), q.units, q.date]);
    const smooth=(pts)=>{ if(!pts.length) return ''; if(pts.length===1) return 'M '+pts[0][0]+' '+pts[0][1]; let d='M '+pts[0][0]+' '+pts[0][1]; for(let i=0;i<pts.length-1;i++){ const p0=pts[i-1]||pts[i], p1=pts[i], p2=pts[i+1], p3=pts[i+2]||p2; const cp1x=p1[0]+(p2[0]-p0[0])/6, cp1y=p1[1]+(p2[1]-p0[1])/6, cp2x=p2[0]-(p3[0]-p1[0])/6, cp2y=p2[1]-(p3[1]-p1[1])/6; d+=' C '+cp1x+' '+cp1y+', '+cp2x+' '+cp2y+', '+p2[0]+' '+p2[1]; } return d; };
    const area=(pts,baseY)=>{ if(!pts.length) return ''; return smooth(pts)+' L '+pts[pts.length-1][0]+' '+baseY+' L '+pts[0][0]+' '+baseY+' Z'; };
    let g='';
    for(let v=low; v<=high+1e-9; v+=step){
      const zero=Math.abs(v)<1e-9;
      g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(v)+'" y2="'+y(v)+'" stroke="'+(zero?'rgba(138,150,171,.55)':'rgba(138,150,171,.22)')+'" stroke-dasharray="'+(zero?'':'4 6')+'"'+(zero?' stroke-width="1.4"':'')+'/>'
        +'<text x="'+(L-8)+'" y="'+(y(v)+4)+'" text-anchor="end"'+(zero?' font-weight="700"':'')+'>'+(zero?'0u':fu(v))+'</text>';
    }
    const n=dates.length, every=Math.max(1,Math.ceil(n/(window.innerWidth<600?4:8)));
    dates.forEach((d,i)=>{ if(i%every===0||i===n-1) g+='<text x="'+x(d)+'" y="'+(H-B+22)+'" text-anchor="middle">'+dfmt(d)+'</text>'; });
    g+='<text x="'+L+'" y="'+(H-6)+'" fill="rgba(138,150,171,.85)" font-size="11">Cumulative units</text>';
    const primary='#2fd7a0';
    const lineLab = tipster.shortLabel || 'Tips';
    const endLab=(pts,c,lab)=>{ if(!pts.length) return ''; const q=pts[pts.length-1]; return '<circle cx="'+q[0]+'" cy="'+q[1]+'" r="5" fill="'+c+'" stroke="#07090e" stroke-width="2"/><text x="'+(q[0]+10)+'" y="'+(q[1]+4)+'" fill="'+c+'" style="fill:'+c+'" font-weight="700">'+lab+' '+fu(q[2])+'</text>'; };
    const data=JSON.stringify(pa.map(q=>[q[0],dfmt(q[3]),fu(q[2])]));
    const legend='<p class="note"><span style="color:'+primary+'">● '+esc(lineLab)+'</span></p>';
    // Summary row: Total, Best month, ROI
    const st = M.stats(rows);
    const byMonth = {};
    rows.filter(r => r.result==='W'||r.result==='L').forEach(r => {
      const day = (M.date(r) || '').slice(0,7);
      if (!day || day.length < 7) return;
      const u = M.pnl(r);
      if (u == null || !Number.isFinite(u)) return;
      byMonth[day] = (byMonth[day]||0) + u;
    });
    let bestM = null, bestV = -Infinity;
    Object.entries(byMonth).forEach(([m,v]) => { if (v > bestV) { bestV = v; bestM = m; } });
    const bestLabel = bestM ? (bestM + ' (' + fu(bestV) + ')') : '—';
    const summary = '<div class="chart-summary"><span>Total <b class="'+(st.units>=0?'pos':'')+'">'+fmtU(st.units)+'</b></span><span>Best month <b>'+esc(bestLabel)+'</b></span><span>ROI <b>'+fmtPct(st.roi)+'</b></span><span>Hit <b>'+fmtPct(st.win_pct)+'</b></span></div>';
    const defs = '<defs><linearGradient id="plAreaGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="'+primary+'" stop-opacity="0.35"/><stop offset="100%" stop-color="'+primary+'" stop-opacity="0"/></linearGradient></defs>';
    return '<div class="chart-wrap" data-pts=\''+esc(data)+'\'><svg class="units-chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Cumulative net units: '+esc(lineLab)+'">'
      +defs+g
      +'<path d="'+area(pa,y(0))+'" fill="url(#plAreaGrad)"></path><path d="'+smooth(pa)+'" fill="none" stroke="'+primary+'" stroke-width="3" stroke-linejoin="round"/>'
      +endLab(pa,primary,lineLab)
      +'<line class="hov" x1="0" x2="0" y1="'+T+'" y2="'+(H-B)+'" stroke="#c9d3e6" stroke-dasharray="3 3" visibility="hidden"/>'
      +'<rect x="'+L+'" y="'+T+'" width="'+(W-L-R)+'" height="'+(H-T-B)+'" fill="transparent" class="hit"/></svg>'
      +'<div class="chart-tip" hidden></div></div>'
      +legend+summary;
  }

  function wireChart() {
    const w=document.querySelector('#summary .chart-wrap'); if(!w) return;
    const pts=JSON.parse(w.dataset.pts), svg=w.querySelector('svg'), tip=w.querySelector('.chart-tip'), hov=svg.querySelector('.hov');
    const move=(ev)=>{
      const e=ev.touches?ev.touches[0]:ev, r=svg.getBoundingClientRect(), vx=(e.clientX-r.left)/r.width*800;
      let best=pts[0]; pts.forEach(p=>{ if(Math.abs(p[0]-vx)<Math.abs(best[0]-vx)) best=p; });
      hov.setAttribute('x1',best[0]); hov.setAttribute('x2',best[0]); hov.setAttribute('visibility','visible');
      tip.hidden=false;
      const seriesName = tipster.shortLabel || "Tips";
      tip.innerHTML='<b>'+esc(best[1])+'</b><br><span style="color:#2fd7a0">'+esc(seriesName)+' '+esc(best[2])+'</span>';
      const left=best[0]/800*r.width; tip.style.left=Math.min(Math.max(0,left-60),r.width-130)+'px';
    };
    svg.addEventListener('mousemove',move); svg.addEventListener('touchstart',move,{passive:true}); svg.addEventListener('touchmove',move,{passive:true});
    svg.addEventListener('mouseleave',()=>{tip.hidden=true;hov.setAttribute('visibility','hidden');});
  }
  function renderSummary() {
    const mine = filtered((tipsterData && tipsterData.results) || [], true);
    headlineRows = mine;
    const tipLabel = tipster.shortLabel || 'Tips';
    const controls = '<div class="summary-sports" role="group" aria-label="Summary sports"><button type="button" data-summary-sport="all" aria-pressed="'+(summarySports.size===sports.length)+'">All sports</button>'
      +sports.map(sp=>'<button type="button" data-summary-sport="'+sp+'" aria-pressed="'+summarySports.has(sp)+'">'+esc(sportLabel(sp))+'</button>').join('')+'</div>';
    const note = '<p class="note"><b>'+esc(tipster.countNote)+'</b> Sport buttons apply to this record and the chart. Colour and date filters above apply too. The sport dropdown is for the other tabs.</p>';
    const cards = '<div class="cards">'+statsHtml(tipLabel+' settled',mine)+'</div>'+unpricedHtml(tipsterData)
      +'<p class="csv-row"><button type="button" id="csvDownload" class="btn-secondary">Download CSV</button> <span class="note">The rows behind this record, with the same sport, colour and date filters, plus a TOTAL row.</span></p>';
    const comparison = '<p class="note">Win % excludes ties/voids. 1 unit per pick at real bookmaker odds. Coverage shows results with known units. Dates are Australia/Sydney: settlement when available, otherwise game start (or placement as a last resort).</p>';
    $("summary").innerHTML=controls+note+cards
      +'<section class="panel"><h3>Cumulative units</h3>'+chartHtml(mine)+'</section>'
      +comparison;
    wireChart();
    const dl = $("csvDownload"); if (dl) dl.addEventListener("click", downloadCsv);
    document.querySelectorAll('[data-summary-sport]').forEach(b=>b.addEventListener('click',()=>{
      const sp=b.dataset.summarySport;
      if(sp==='all') { const all=summarySports.size===sports.length; summarySports.clear(); if(!all) sports.forEach(s=>summarySports.add(s)); }
      else summarySports.has(sp)?summarySports.delete(sp):summarySports.add(sp);
      renderSummary();
    }));
  }
  // ProbaLab: games with no bookmaker price on file are not in results (so not in the units). One muted line + list.
  function unpricedHtml(block) {
    const u = block && block.summary && block.summary.unpriced;
    const n = u ? M.number(u.count) : null;
    if (!n || n <= 0) return "";
    const rows = (block.unpriced || []);
    const list = rows.length
      ? '<details class="unpriced-list"><summary>Show them</summary><div class="table-wrap"><table class="tips compact"><thead><tr><th>Game day</th><th>Game</th><th>Pick</th><th>Res</th></tr></thead><tbody>'
        + rows.map((r) => "<tr><td>" + esc(shortDate(r.kickoff_utc || r.placed_utc)) + "</td>" + gameCell(r) + "<td>" + esc(shortSel(r.selection)) + "</td><td>" + esc(r.result || "—") + "</td></tr>").join("")
        + "</tbody></table></div></details>"
      : "";
    return '<p class="note muted" id="unpricedNote">' + esc(M.unpricedLine(n)) + "</p>" + list;
  }
  // CSV download: exactly the rows behind the headline record on screen (same snapshot, same sport / colour / date filters).
  let headlineRows = [];
  function downloadCsv() {
    const ymd = M.day(new Date().toISOString());
    const blob = new Blob([M.toCsv(headlineRows)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = M.csvFilename(tipster.name, ymd);
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function renderAttention() {
    $("attnPanel").classList.add("hidden");
    $("attention").innerHTML = '';
  }
  function renderToday() {
    const now = Date.now();
    const rows = filtered(data.today || []).filter((p) => Date.parse(p.tipoff_utc) > now).sort((a, b) => Date.parse(a.tipoff_utc) - Date.parse(b.tipoff_utc));
    const by = {};
    rows.forEach((p) => { (by[p.sport] ??= []).push(p); });
    const order = sports.filter((s) => by[s]).concat(Object.keys(by).filter((s) => !sports.includes(s)).sort());
    if (!order.length) { $("today").innerHTML = '<p class="muted">No upcoming picks.</p>'; return; }
    $("today").innerHTML = order.map((sport) => {
      const body = by[sport].map((p) => "<tr><td>" + esc(dateTime(p.tipoff_utc)) + "</td>"
          + '<td class="game">' + esc(short(p.game)) + "</td>"
          + "<td>" + esc(shortSel(p.selection)) + "</td>"
          + "<td>" + lightCell(p) + "</td>"
          + "<td>" + fmtPct(p.win_pct) + "</td>"
          + "<td>" + fmtOdds(p.current_price) + "</td>"
          + "<td>" + warnTag(p) + "</td></tr>").join("");
      return '<div class="sport-block panel"><div class="oddsfmt-bar"><h3>' + esc(sportLabel(sport)) + '</h3><button type="button" class="oddsfmt" aria-label="Odds format">DEC ⇄</button></div><div class="table-wrap"><table class="tips"><thead><tr>'
        + "<th>Tip-off</th><th>Game</th><th>Pick</th><th>Light</th><th>Win %</th><th>Price</th><th>Flags</th>"
        + "</tr></thead><tbody>" + body + "</tbody></table></div></div>";
    }).join("");
  }
  function betFilter(rows) { return filtered(rows); }
  const shortDate = (v) => v && !Number.isNaN(new Date(v).getTime()) ? new Intl.DateTimeFormat('en-AU', {timeZone:'Australia/Sydney', day:'numeric', month:'short'}).format(new Date(v)) : "—";
  const gameCell = (r) => '<td class="game"><span class="sp">' + esc(String(r.sport || "").toUpperCase() === "CHAMP" ? "CHAMP" : r.sport || "") + '</span> ' + esc(short(r.game)) + "</td>";
  function renderOpen() {
    const rows = betFilter((tipsterData && tipsterData.open_bets) || []);
    if (!rows.length) { $("open").innerHTML = '<p class="muted">No tips yet.</p>'; return; }
    $("open").innerHTML = '<div class="oddsfmt-bar"><button type="button" class="oddsfmt" aria-label="Odds format">DEC ⇄</button></div><div class="table-wrap"><table class="tips compact"><thead><tr>'
      + "<th>Placed</th><th>Game day</th><th>Game</th><th>Pick</th><th>Light</th><th>Price</th><th>Units</th><th>Flags</th>"
      + "</tr></thead><tbody>"
      + rows.map((r) => "<tr><td>" + esc(shortDate(r.placed_utc)) + "</td><td>" + esc(shortDate(r.kickoff_utc)) + "</td>" + gameCell(r)
          + "<td>" + esc(shortSel(r.selection)) + "</td>"
          + "<td>" + lightCell(r) + "</td>"
          + "<td>" + fmtOdds(r.price_taken) + "</td>"
          + '<td class="u">' + fmtU(r.units) + "</td>"
          + '<td class="fl">' + betFlags(r) + "</td></tr>").join("")
      + "</tbody></table></div>";
  }
  function renderResults() {
    const rows = betFilter((tipsterData && tipsterData.results) || []).filter((r) => r.result === "W" || r.result === "L").sort((a, b) => String(b.placed_utc || "").localeCompare(String(a.placed_utc || "")));
    if (!rows.length) { $("results").innerHTML = '<p class="muted">No results in this filter.</p>'; return; }
    $("results").innerHTML = '<div class="oddsfmt-bar"><button type="button" class="oddsfmt" aria-label="Odds format">DEC ⇄</button></div><div class="table-wrap"><table class="tips compact"><thead><tr>'
      + "<th>Game day</th><th>Game</th><th>Pick</th><th>Light</th><th>Odds</th><th>Res</th><th>Stake</th><th>P/L</th><th class=\"opt\">CLV</th>"
      + "</tr></thead><tbody>"
      + rows.map((r) => "<tr><td>" + esc(shortDate(r.kickoff_utc || r.placed_utc)) + "</td>" + gameCell(r)
          + "<td>" + esc(shortSel(r.selection)) + "</td>"
          + "<td>" + lightCell(r) + "</td>"
          + "<td>" + fmtOdds(r.price_taken) + "</td>"
          + "<td>" + esc(r.result) + "</td>"
          + '<td class="u">' + fmtU(r.units) + "</td>"
          + '<td class="u ' + clsU(M.pnl(r)) + '">' + fmtU(M.pnl(r)) + "</td>"
          + '<td class="opt">' + fmtPct(r.clv_pct) + "</td></tr>").join("")
      + "</tbody></table></div>";
  }
  function showTab(name) {
    tab = name;
    ["today", "open", "results", "summary"].forEach((t) => {
      $(t + "Pane").classList.toggle("hidden", t !== name);
      const b = document.querySelector('[data-tab="' + t + '"]');
      if (b) b.classList.toggle("on", t === name);
    });
    $("filters").classList.remove("hidden");
    $("fSport").disabled = name === "summary";
  }
  function renderAll() {
    $("meta").textContent = "Updated " + dateTime(data.generated_at) + " · units only · " + tipster.name;
    const pitch = $("deskPitch"); if (pitch) pitch.textContent = [tipster.pitch, tipster.focus].filter(Boolean).join(" · ");
    const title = $("deskTitle"); if (title) title.textContent = tipster.name;
    const onote = $("openNote"); if (onote) onote.textContent = tipster.openNote;
    renderAttention();
    renderSummary();
    renderToday();
    renderOpen();
    renderResults();
  }
  let memberRole = null, memberSession = null, isOwner = false;
  async function ensureProfile(session) {
    const email = session.user.email;
    const { data: allow } = await sb.from("member_allowlist").select("role, active").ilike("email", email).maybeSingle();
    if (!allow || allow.active === false) return false; // a Whop membership that ended keeps its row, inactive
    memberRole = allow.role;
    isOwner = M.isOwnerAccount(email, allow.role);
    await sb.from("member_profiles").upsert({ user_id: session.user.id, email, role: allow.role }, { onConflict: "user_id" });
    return true;
  }
  async function loadIsolatedBlock(id) {
    // Isolated snapshot only (never John's open_bets/results).
    const { data: row } = await sb.from("tips_page_snapshot").select("payload, generated_at").eq("id", id).maybeSingle();
    const p = (row && row.payload) || {};
    if (!row || !row.payload) return { open_bets: [], results: [], generated_at: null, found: false };
    return {
      open_bets: Array.isArray(p.open_bets) ? p.open_bets : [],
      results: Array.isArray(p.results) ? p.results : [],
      generated_at: p.generated_at || row.generated_at || null,
      summary: p.summary || null,
      unpriced: Array.isArray(p.unpriced) ? p.unpriced : [],
      today: Array.isArray(p.today) ? p.today : [],
      found: true,
    };
  }
  // 18 Dec 2026: everyone (owner included) reads only tips_page_snapshot id=probalab. No John document, no multis.
  async function loadTips() {
    await loadInjuries();
    tipsterData = await loadIsolatedBlock("probalab");
    data = { generated_at: tipsterData.generated_at || null, today: tipsterData.today || [], open_bets: [], results: [], pl_results: [], needs_attention: [] };
    renderAll();
  }
  function setAuthed(on, email) {
    const boot = $("bootPane");
    if (boot) boot.classList.toggle("hidden", on);
    $("appPane").classList.toggle("hidden", !on);
    $("who").textContent = on ? ("Signed in as " + email) : "";
  }
  function hasAuthParams() {
    const h = location.hash || "";
    const q = location.search || "";
    return /access_token|refresh_token|type=magiclink|type=recovery|type=signup|code=/.test(h + q);
  }
  function goWaitlist() {
    if (hasAuthParams()) return;
    location.replace("/members");
  }
  async function boot() {
    sb = window.supabase.createClient(SB_URL, SB_ANON, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    $("signOut").addEventListener("click", async () => {
      if (window.MembersOwner) await MembersOwner.clear();
      await sb.auth.signOut();
      location.replace("/members");
    });
    document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => showTab(b.dataset.tab)));
    ["fSport", "fFrom", "fTo"].forEach((id) => {
      $(id).addEventListener("change", () => {
        renderAttention(); renderSummary(); renderToday(); renderOpen(); renderResults();
      });
    });
    colourControls();
    showTab("today");

    let sawSession = false;
    sb.auth.onAuthStateChange((_event, session) => {
      setTimeout(async () => {
      if (!session) {
        setAuthed(false);
        setTimeout(() => { if (!sawSession) goWaitlist(); }, hasAuthParams() ? 2500 : 400);
        return;
      }
      sawSession = true;
      const ok = await ensureProfile(session);
      if (!ok) {
        await sb.auth.signOut();
        location.replace("/members?denied=1");
        return;
      }
      memberSession = session;
      if (!M.canViewDesk(tipsterId, isOwner)) {
        location.replace("/members");
        return;
      }
      if (isOwner && window.MembersOwner) await MembersOwner.claim(session);
      try { sessionStorage.removeItem("pl_owner_gate"); } catch (_) {}
      setAuthed(true, session.user.email);
      try {
        await loadTips();
        $("loadMsg").textContent = "";
      } catch (err) { $("loadMsg").textContent = "Could not load tips: " + (err.message || err); }
      }, 0);
    });
  }
  boot();
})();

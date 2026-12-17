// Shared HTML for the members tips desk (4 tabs).
// 18 Dec 2026: ProbaLab Members ("probalab") is the only desk; the route 301s every retired id before it gets here.
// 18 Dec 2026: the ProbaLab desk filters NBA, NFL & NHL only; the owner-only desks keep the full list.
export function sportOptions(id) {
  const core = '<option value="">All</option><option>NBA</option><option>NFL</option><option>NHL</option>';
  return id === "probalab" ? core : core + '<option>EPL</option><option value="CHAMP">Championship</option><option value="TENNIS">Tennis</option>';
}
export function tipsDeskBody(_tipsterId = "probalab") {
  const safe = "probalab";
  const title = "ProbaLab Members";
  return `
  <div class="tips-app" data-tipster="${safe}">
    <p class="eyebrow">// private · members · units only</p>
    <p class="crumbs tips-back"><a href="/members">← ProbaLab Members</a></p>
    <h1 id="deskTitle">${title}</h1>
    <p class="note" id="deskPitch"></p>
    <p class="note">Units only. Bankroll never shown.</p>

    <section id="bootPane" class="panel">
      <p class="muted">Checking your sign-in…</p>
      <p class="note"><a href="/members">Members</a></p>
    </section>

    <div id="appPane" class="hidden">
      <div class="tips-toolbar">
        <span id="who" class="muted"></span>
        <button type="button" id="signOut">Sign out</button>
      </div>
      <p id="meta" class="subline"></p>
      <p id="loadMsg" class="msg"></p>

      <section class="panel" id="attnPanel">
        <h2>Needs attention</h2>
        <div id="attention"></div>
      </section>

      <div class="tips-tabs" role="tablist">
        <button type="button" data-tab="today" class="on">Upcoming</button>
        <button type="button" data-tab="open">Tips</button>
        <button type="button" data-tab="results">Results</button>
        <button type="button" data-tab="summary">Summary</button>
      </div>

      <div id="filters" class="tips-filters hidden">
        <label>Sport<select id="fSport">${sportOptions(safe)}</select></label>
        <div id="colourFilters" class="colour-filters" role="group" aria-label="Pick colours"></div>
        <label>From<input id="fFrom" type="date"></label>
        <label>To<input id="fTo" type="date"></label>
      </div>

      <section id="todayPane"><div id="today"></div></section>
      <section id="openPane" class="hidden panel"><p class="note" id="openNote">Open tips awaiting settlement.</p><div id="open"></div></section>
      <section id="resultsPane" class="hidden panel"><div id="results"></div></section>
      <section id="summaryPane" class="hidden"><div id="summary"></div></section>
    </div>
  </div>
  <link rel="stylesheet" href="/members-tips.css">
  <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js"></script>
  <script src="/members-tips-model.js"></script>
  <script src="/members-owner.js"></script>
  <script src="/odds.js"></script>
  <script src="/lights.js"></script>
  <script src="/members-tips-app.js"></script>`;
}

export function tipsDeskResponse(shell, html, _tipsterId = "probalab") {
  const safe = "probalab";
  const page = shell({
    title: "ProbaLab Members tips | ProbaLab",
    description: "Private tipster desk",
    path: `/members/tips/${safe}`,
    body: tipsDeskBody(safe),
    noindex: true,
    signup: false,
  });
  const res = html(page, 200, 0);
  const headers = new Headers(res.headers);
  headers.set("cache-control", "no-store");
  headers.set("x-robots-tag", "noindex, nofollow");
  return new Response(res.body, { status: res.status, headers });
}

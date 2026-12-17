/* ProbaLab Members lobby. Logged-out → sign in (waitlist secondary). Logged-in → the ProbaLab System card.
   18 Dec 2026: ProbaLab Members is the only card, for members and the owner alike. */
(function () {
  const SB_URL = "https://zwdpsereqicvzbtfrrnd.supabase.co";
  const SB_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inp3ZHBzZXJlcWljdnpidGZycm5kIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIwNDM4MjYsImV4cCI6MjEwNzYxOTgyNn0.c19K-qMceIR0Jp2HpyO_FCL3rE2AWcP_YbGcYi-8iBg";
  const M = window.TipsModel;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtU = (x) => {
    if (M.number(x) == null) return "—";
    const n = Number(x);
    return (n > 0 ? "+" : "") + n.toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1") + "u";
  };
  const clsU = (x) => (x == null ? "" : Number(x) > 0 ? "pos" : Number(x) < 0 ? "neg" : "");

  let sb, memberSession = null, memberRole = null, isOwner = false;

  // Settled W–L / units / ROI for the ProbaLab card (results rows only; unpriced games are not in results).
  function cardStats(payload) {
    const rows = ((payload && payload.results) || []).filter((r) => M.valid(r) && (r.result === "W" || r.result === "L"));
    return M.stats(rows);
  }

  function tipsterBlurb(id) {
    const meta = (M && M.tipsterMeta) ? M.tipsterMeta(id) : null;
    return (meta && meta.blurb) || (meta && meta.pitch) || "";
  }

  function nameBtn(id, name) {
    return '<button type="button" class="tipster-name-btn" data-tipster-info="' + esc(id)
      + '" aria-expanded="false" aria-haspopup="dialog">' + esc(name) + '</button>';
  }

  function liveCard(opts) {
    const st = opts.stats || {};
    const wl = (st.wins != null && st.losses != null) ? (st.wins + "–" + st.losses) : "—";
    const tid = opts.id || "john";
    const badge = opts.badge || "Live";
    const badgeCls = opts.badgeClass || "ok";
    return '<a class="tipster-card live" href="' + esc(opts.href) + '">'
      + '<div class="tipster-card-top"><h2>' + nameBtn(tid, opts.name) + '</h2><span class="badge ' + esc(badgeCls) + '">' + esc(badge) + '</span></div>'
      + (opts.focus ? '<p class="tipster-focus">' + esc(opts.focus) + '</p>' : '')
      + '<p class="tipster-pitch">' + esc(opts.pitch) + '</p>'
      + '<dl class="stat-grid tipster-stats">'
      + '<div><dt>W–L</dt><dd>' + esc(wl) + '</dd></div>'
      + '<div><dt>Net units</dt><dd class="' + clsU(st.units) + '">' + fmtU(st.units) + '</dd></div>'
      + (opts.roi ? '<div><dt>ROI</dt><dd class="' + clsU(st.roi) + '">' + (st.roi == null ? "—" : (st.roi > 0 ? "+" : st.roi < 0 ? "−" : "") + Math.abs(st.roi * 100).toFixed(1) + "%") + '</dd></div>' : '')
      + '</dl>'
      + '<p class="note tipster-footnote">' + esc(opts.footnote) + '</p>'
      + '<span class="tipster-cta">Open desk →</span></a>';
  }

  // Player Props card: same card style as the desks, but no W–L or units (projections, not tips).
  // 29 Nov 2026: props are paused (/props* redirects home), so the card is hidden. Set false to bring it back.
  const PROPS_PAUSED = true;
  function propsCard() {
    if (PROPS_PAUSED) return "";
    return '<a class="tipster-card live props-card" href="/props/nba">'
      + '<div class="tipster-card-top"><h2>Player Props</h2><span class="badge taken">New</span></div>'
      + '<p class="tipster-focus">NBA</p>'
      + '<p class="tipster-pitch">Every NBA player: points, rebounds, assists and threes, with the line, our predictions. Updated every morning.</p>'
      + '<span class="tipster-cta">Open props →</span></a>';
  }

  // 18 Dec 2026: the ProbaLab Members card only, for members and the owner alike.
  function renderLobby(plPayload) {
    const probalab = cardStats(plPayload || { results: [] });
    const genAt = plPayload && plPayload.generated_at;
    const gen = genAt
      ? new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZoneName: "short" }).format(new Date(genAt))
      : "—";
    $("lobbyMeta").textContent = "Updated " + gen;
    $("tipsterCards").innerHTML =
      liveCard({
        id: "probalab",
        name: "ProbaLab Members",
        focus: "The ProbaLab System · NBA · NFL · NHL",
        pitch: "Qualified ProbaLab picks across NBA, NFL, and NHL, graded at real Australian bookmaker odds.",
        footnote: "Every settled pick counts, 1 unit at real bookmaker odds, wins and losses both.",
        href: "/members/tips/probalab",
        stats: probalab,
        roi: true,
      })
      + propsCard();
  }

  async function ensureProfile(session) {
    const email = session.user.email;
    const { data: allow } = await sb.from("member_allowlist").select("role, active").ilike("email", email).maybeSingle();
    if (!allow || allow.active === false) return false; // a Whop membership that ended keeps its row, inactive
    memberRole = allow.role;
    isOwner = M.isOwnerAccount(email, allow.role);
    await sb.from("member_profiles").upsert({ user_id: session.user.id, email, role: allow.role }, { onConflict: "user_id" });
    return true;
  }

  // 18 Dec 2026: everyone (owner included) reads only tips_page_snapshot id=probalab. No other desk rows, no static files.
  async function loadSnapshot() {
    const { data: row, error } = await sb.from("tips_page_snapshot").select("payload, generated_at").eq("id", "probalab").maybeSingle();
    if (error) throw error;
    const payload = (row && row.payload) || null;
    if (payload && !payload.generated_at && row.generated_at) payload.generated_at = row.generated_at;
    renderLobby(payload);
  }

  function show(mode) {
    $("bootPane").classList.toggle("hidden", mode !== "boot");
    $("lobbyPane").classList.toggle("hidden", mode !== "lobby");
    $("publicPane").classList.toggle("hidden", mode !== "public");
  }

  // ?next=/props/nba: return to that page after a members sign-in. Same-site paths only
  // (must start with one "/", letters/digits/-/_// only), so it can never send anyone off-site.
  function nextPath() {
    const n = new URLSearchParams(location.search).get("next") || "";
    return /^\/(?![\/\\])[A-Za-z0-9\/_-]*$/.test(n) && n !== "/members" ? n : "";
  }

  function wirePublic() {
    wireTipsterInfo(document);
    if (/[?&]denied=1/.test(location.search)) {
      const dn = $("deniedNote");
      if (dn) dn.style.display = "block";
    }
    const f = $("waitlistForm");
    if (f) f.addEventListener("submit", function (e) {
      e.preventDefault();
      const m = $("wlMsg"), b = f.querySelector("button");
      b.disabled = true; m.textContent = "Joining…";
      fetch("/api/members-waitlist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: f.email.value, website: f.website.value, source: f.source.value })
      }).then((r) => r.json()).then((j) => {
        m.textContent = j.ok
          ? "Thanks — you're on the waitlist. We'll email you when a seat opens."
          : (j.error || "Something went wrong. Please try again.");
        if (j.ok) f.email.value = "";
        b.disabled = false;
      }).catch(() => {
        m.textContent = "Something went wrong. Please try again.";
        b.disabled = false;
      });
    });

    const lf = $("memberLoginForm");
    if (lf && window.supabase) {
      lf.addEventListener("submit", function (e) {
        e.preventDefault();
        const msg = $("memberLoginMsg");
        msg.textContent = "Signing in…";
        sb.auth.signInWithPassword({
          email: $("memberEmail").value.trim(),
          password: $("memberPassword").value
        }).then((res) => {
          if (res.error) { msg.textContent = res.error.message; return; }
          msg.textContent = "Signed in — opening ProbaLab Members…";
          location.replace(nextPath() || "/members");
        });
      });
    }
    // Joined on Whop (no password yet) or forgot it: /api/password-setup emails a one-time link to /members/welcome.
    const pf = $("pwSetupForm");
    if (pf) pf.addEventListener("submit", function (e) {
      e.preventDefault();
      const msg = $("pwSetupMsg"), btn = $("pwSetupBtn");
      const email = ($("memberEmail") ? $("memberEmail").value : "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        msg.textContent = "Enter the email you used at checkout in the Email box above first.";
        if ($("memberEmail")) $("memberEmail").focus();
        return;
      }
      btn.disabled = true;
      msg.textContent = "Sending…";
      fetch("/api/password-setup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, website: pf.website ? pf.website.value : "" })
      }).then((r) => r.json()).then((j) => {
        msg.textContent = (j && (j.message || j.error)) || "Something went wrong. Please try again.";
      }).catch(() => {
        msg.textContent = "Something went wrong. Please try again.";
      }).finally(() => { btn.disabled = false; });
    });
  }


  let openPop = null;

  function closeTipsterPop() {
    if (!openPop) return;
    const { btn, pop } = openPop;
    btn.setAttribute("aria-expanded", "false");
    btn.removeAttribute("aria-controls");
    pop.remove();
    openPop = null;
  }

  function openTipsterPop(btn) {
    const id = btn.getAttribute("data-tipster-info") || "john";
    const meta = (M && M.tipsterMeta) ? M.tipsterMeta(id) : { name: btn.textContent.trim(), blurb: tipsterBlurb(id) };
    const text = meta.blurb || meta.pitch || tipsterBlurb(id);
    if (!text) return;
    closeTipsterPop();
    const pop = document.createElement("div");
    pop.className = "tipster-popover";
    pop.id = "tipster-pop-" + id;
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", (meta.name || id) + " tipster");
    pop.innerHTML = '<p class="tipster-pop-title">' + esc(meta.name || btn.textContent.trim()) + '</p>'
      + '<p class="tipster-pop-body">' + esc(text) + '</p>';
    const host = btn.closest("li, .tipster-card-top, h2") || btn.parentElement || document.body;
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    host.appendChild(pop);
    btn.setAttribute("aria-expanded", "true");
    btn.setAttribute("aria-controls", pop.id);
    openPop = { btn, pop };
    // Keep inside viewport on small screens
    requestAnimationFrame(() => {
      const r = pop.getBoundingClientRect();
      if (r.right > window.innerWidth - 8) pop.style.left = Math.max(8, window.innerWidth - r.width - 8 - host.getBoundingClientRect().left) + "px";
      if (r.bottom > window.innerHeight - 8) pop.style.top = "auto", pop.style.bottom = "calc(100% + 8px)";
    });
  }

  function wireTipsterInfo(root) {
    const scope = root || document;
    scope.addEventListener("click", (e) => {
      const btn = e.target.closest && e.target.closest("[data-tipster-info]");
      if (btn) {
        e.preventDefault();
        e.stopPropagation();
        if (openPop && openPop.btn === btn) { closeTipsterPop(); return; }
        openTipsterPop(btn);
        return;
      }
      if (openPop && !(e.target.closest && e.target.closest(".tipster-popover"))) closeTipsterPop();
    }, true);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeTipsterPop();
    });
  }

  async function boot() {
    show("boot");
    wirePublic();
    if (!window.supabase) { show("public"); return; }
    sb = window.supabase.createClient(SB_URL, SB_ANON, {
      auth: { persistSession: true, autoRefreshToken: true }
    });
    $("signOut").addEventListener("click", async () => {
      if (window.MembersOwner) await MembersOwner.clear();
      await sb.auth.signOut();
      location.replace("/members");
    });
    const { data } = await sb.auth.getSession();
    const session = data && data.session;
    if (!session) { show("public"); return; }
    const ok = await ensureProfile(session);
    if (!ok) {
      await sb.auth.signOut();
      location.replace("/members?denied=1");
      return;
    }
    memberSession = session;
    if (isOwner && window.MembersOwner) await MembersOwner.claim(session);
    const next = nextPath();
    if (next) { location.replace(next); return; }
    $("who").textContent = "Signed in as " + session.user.email + (isOwner ? " · owner" : "");
    show("lobby");
    try {
      await loadSnapshot();
      $("lobbyMsg").textContent = "";
    } catch (err) {
      $("lobbyMsg").textContent = "Could not load the members record: " + (err.message || err);
      // Still show coming-soon + empty live shells so the lobby is usable
      renderLobby(null);
    }
  }
  boot();
})();

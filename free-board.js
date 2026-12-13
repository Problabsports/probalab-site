/* free-board.js — soft email unlock for the free board, plus the shared sign-up submit (window.PLSignup).
 *
 * Free for everyone: Today's top pick and the first 2 upcoming games per sport on each list. From game #3 on
 * (home, /today, sport pages), unless localStorage pl_free_unlocked === "1" or a member is signed in, only the
 * model numbers are blurred: win chance, fair price, the pick and its light. Team names, kickoff times and the HTML
 * itself are untouched (crawlers and screen readers still get the full page). This is a soft gate by design.
 *
 * One inline unlock card sits above the first locked game. Submitting it posts to /api/subscribe (Supabase
 * newsletter_signups; an email already on file still returns ok), then sets pl_free_unlocked=1 and unblurs every
 * game straight away, no reload. The home page callout uses PLSignup.submit too, so it unlocks the board as well.
 * Once unlocked, the home callout is swapped for the Live Member Desks strip (refreshHome, below).
 */
(function () {
  "use strict";
  var KEY = "pl_free_unlocked";
  var DISCORD = "https://discord.gg/B8Q2hH26hV"; // same invite as functions/_shared/discord.js
  var SITEKEY = "0x4AAAAAAF1-8hWamb8_PqUn";
  var FREE_PER_SPORT = 2;
  var HEADLINE = "Unlock today’s full NBA, NFL & NHL fair-odds board — 100% Free";
  var SUBTEXT = "Enter your email once for instant full-board access on this device, our free Discord live-alert link, and ProbaLab recap updates.";
  var DONE_BTN = "Board Unlocked — Join Free Discord for Live Alerts";

  var store = {
    get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} },
  };
  /** A signed-in Supabase session (members pages persist it as sb-<project>-auth-token). */
  function memberSession() {
    try {
      for (var i = 0; i < window.localStorage.length; i++) {
        var k = window.localStorage.key(i);
        if (/^sb-[a-z0-9]+-auth-token$/.test(k || "")) {
          var v = window.localStorage.getItem(k) || "";
          if (v.indexOf("access_token") >= 0 || v.indexOf("refresh_token") >= 0) return true;
        }
      }
    } catch (e) {}
    return false;
  }
  function isUnlocked() { return store.get(KEY) === "1" || memberSession(); }
  var esc = function (t) { return String(t == null ? "" : t).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };

  // ------------------------------------------------------------------ shared sign-up (Turnstile optional)
  var tsLoad = null;
  function loadTurnstile() {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    if (tsLoad) return tsLoad;
    tsLoad = new Promise(function (res, rej) {
      var sc = document.createElement("script");
      sc.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      sc.async = true;
      sc.onload = function () { window.turnstile ? res(window.turnstile) : rej(new Error("turnstile")); };
      sc.onerror = function () { tsLoad = null; rej(new Error("turnstile")); };
      document.head.appendChild(sc);
    });
    return tsLoad;
  }
  /** A Turnstile token, or "" if the widget can't load, errors or stalls: the server only demands a token when
   *  TURNSTILE_SECRET is configured, so a broken or missing key never blocks a real visitor. */
  function turnstileToken(form) {
    var box = form.querySelector("[data-ts]");
    if (!box) return Promise.resolve("");
    var widget = loadTurnstile().then(function (ts) {
      return new Promise(function (res, rej) {
        if (form._tsId != null) { try { ts.remove(form._tsId); } catch (e) {} }
        box.innerHTML = "";
        form._tsId = ts.render(box, {
          sitekey: SITEKEY, action: "subscribe", theme: "dark", appearance: "interaction-only",
          callback: res, "error-callback": function () { rej(new Error("ts")); }, "timeout-callback": function () { rej(new Error("ts")); },
        });
      });
    });
    var giveUp = new Promise(function (res) { setTimeout(function () { res(""); }, 12000); });
    return Promise.race([widget, giveUp]).catch(function () { return ""; });
  }
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  /** Posts a sign-up form ({email, website, source}). Resolves {ok, message} or {ok:false, error}. Unlocks on ok. */
  function submit(form) {
    var email = String(form.email.value || "").trim();
    if (!EMAIL_RE.test(email)) return Promise.resolve({ ok: false, error: "Please enter a valid email address.", field: true });
    return turnstileToken(form).then(function (token) {
      return fetch("/api/subscribe", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: email, website: form.website ? form.website.value : "", source: form.source ? form.source.value : "", "cf-turnstile-response": token }),
      }).then(function (r) { return r.json(); });
    }).then(function (j) {
      if (j && j.ok) unlock();
      return j && typeof j === "object" ? j : { ok: false, error: "Something went wrong. Please try again." };
    }).catch(function () { return { ok: false, error: "Something went wrong. Please try again." }; });
  }
  document.addEventListener("focusin", function (e) {
    if (e.target && e.target.closest && e.target.closest("form[data-signup], form[data-unlock]")) loadTurnstile().catch(function () {});
  });

  // ------------------------------------------------------------------ the gate
  // Pages with an upcoming board. Game pages, results, teams and members are never gated.
  var PATH_OK = /^\/(?:(?:today|nba|nfl|nhl|epl)(?:\/(?:app|today))?)?\/?$/;
  var now = function () { return Date.now(); };
  var upcoming = function (el) {
    var s = el.getAttribute("data-start");
    var t = s ? Date.parse(s) : NaN;
    return !isFinite(t) || t > now() - 3 * 3600e3;
  };
  var TYPES = [
    { id: "card", sel: "article.card[data-sport]",
      skip: function (el) { return el.classList.contains("done") || !!el.closest(".hp-pick") || !upcoming(el); },
      sport: function (el) { return el.getAttribute("data-sport"); },
      key: function (el) { return el.getAttribute("data-game") || el.getAttribute("data-abbr") + el.getAttribute("data-start"); } },
    { id: "row", sel: "ul.games > li[data-sport]",
      skip: function (el) { return !!el.querySelector(".r") || !upcoming(el); },
      sport: function (el) { return el.getAttribute("data-sport"); },
      key: function (el) { var a = el.querySelector("a[href]"); return a ? a.getAttribute("href") : el.getAttribute("data-abbr") + el.getAttribute("data-start"); } },
    // Phase 2.1 matchup cards (/today, /nba, /nfl, /nhl, /<sport>/today): settled cards are never locked
    { id: "mc", sel: "article.mc[data-sport]",
      skip: function (el) { return el.classList.contains("mc-done") || !upcoming(el); },
      sport: function (el) { return el.getAttribute("data-sport"); },
      key: function (el) { return el.getAttribute("data-game") || el.getAttribute("data-abbr") + el.getAttribute("data-start"); } },
    { id: "pf", sel: ".pf-card[data-pf-key]",
      skip: function (el) { return !!el.querySelector(".pf-res"); },
      sport: function (el) { return String(el.getAttribute("data-pf-key") || "").split(":")[0]; },
      key: function (el) { return el.getAttribute("data-pf-key"); } },
    { id: "tick", sel: ".ticker .track > a", card: false,
      skip: function () { return false; },
      sport: function (el) { var s = el.querySelector("small"); return s ? s.textContent.trim().toLowerCase() : "x"; },
      key: function (el) { return el.getAttribute("href"); } },
  ];

  var CSS = [
    ".pl-lock-card :is(.chip,.bv-tag,.tipflag,.pc,.bar,.prices dd),",
    ".pl-lock-row :is(.p,.chip-with-warn,.fp,.gap,.best-tag),",
    ".pl-lock-pf :is(.pf-lights,.pf-gauge,.pf-pick b,.pf-foot-r,.pf-tick),",
    ".pl-lock-mc :is(.mc-lights,.mc-gauge,.mc-tag,.mc-price,.mc-note),",
    ".pl-lock-tick :is(b,.pc),",
    // Injury watch on a locked game: the note (player names + "Light not changed by this") blurs like the numbers
    ".pl-lock-card .injury-watch-note,.pl-lock-row .injury-watch-note,.pl-lock-pf .pf-inj-detail{filter:blur(6px) grayscale(1);-webkit-user-select:none;user-select:none;opacity:.8}",
    // ...while the ⚠ INJURY WATCH label stays as a muted, inert teaser and MORE is hidden until unlock
    ".pl-lock-card .injury-watch,.pl-lock-row .injury-watch{border-color:var(--line-hi,#2a3150)!important;background:transparent!important;box-shadow:none!important;pointer-events:none!important}",
    ".pl-lock-card .injury-watch-label,.pl-lock-row .injury-watch-label{text-shadow:none!important;opacity:.85}",
    ".pl-lock-pf .pf-card-inj{pointer-events:none!important}",
    // a locked matchup card: no light accent, the picked team reads like the other one, the injury fold stays shut
    ".mc.pl-lock-mc{box-shadow:none!important}.pl-lock-mc .mc-team.is-pick{color:var(--muted,#94a3b8)!important;font-weight:500!important}",
    ".pl-lock-mc .mc-inj{pointer-events:none!important}.pl-lock-mc .mc-inj p{display:none!important}",
    "html.pf .pl-lock-pf .pf-injchip{border-color:var(--pf-line-hi,#2b3a52)!important;background:transparent!important;cursor:default!important}",
    ".pl-lock-card .injury-watch-caret,.pl-lock-card .injury-watch-more,.pl-lock-row .injury-watch-more,.pl-lock-pf .pf-inj-more{display:none!important}",
    // a long list folded in <details> (app cards) stays shut while locked, even if it was open before the lock
    ".pl-lock-card details.injury-watch-fold[open] .injury-watch-note{display:none!important}",
    ".pl-lock-card.tip,.pl-lock-card.super{border-color:var(--line-hi,#2a3150)!important;box-shadow:none!important}",
    ".pl-lock-card.tip::before,.pl-lock-card.super::before{display:none!important}",
    ".pl-lock-row.has-value{background:none!important}",
    ".pl-lock-pf{--pf-lc:var(--pf-line-hi,#2b3a52)!important;--pf-lc-soft:rgba(52,61,94,.2)!important}",
    "html.pf .pf-card.pl-lock-pf{box-shadow:inset 4px 0 0 var(--pf-line-hi,#2b3a52)!important}",
    ".pl-lock-pf .pf-team.pf-picked{font-weight:inherit!important;color:inherit!important}",
    ".pl-unlock-wrap,ul.games>li.pl-unlock-wrap{display:block!important;list-style:none;grid-column:1/-1;margin:12px 0!important;padding:0!important;border:0!important;background:none!important;min-height:0!important}",
    ".pl-unlock{position:relative;padding:18px;border:1px solid var(--cyan,#19e3ff);border-radius:12px;color:var(--ink,#e8ecf5);",
    "background:linear-gradient(160deg,rgba(25,227,255,.12),rgba(255,47,192,.06) 70%);box-shadow:0 0 32px rgba(25,227,255,.18)}",
    ".pl-unlock .plu-eyebrow{margin:0 0 6px;font:600 11px var(--f-mono,monospace);letter-spacing:.16em;text-transform:uppercase;color:var(--cyan,#19e3ff)}",
    ".pl-unlock .plu-title{margin:0 0 6px;font:700 clamp(17px,2.2vw,21px)/1.2 var(--f-display,inherit);letter-spacing:.02em;text-transform:none;color:var(--ink,#fff)}",
    ".pl-unlock .plu-sub{margin:0 0 12px;font-size:14px;line-height:1.45;color:var(--muted,#8a96ab)}",
    ".pl-unlock .plu-row{display:flex;gap:8px;flex-wrap:wrap}",
    ".pl-unlock input[type=email]{flex:1 1 200px;min-width:0;min-height:48px;box-sizing:border-box;background:var(--bg,#07090e);color:var(--ink,#fff);border:1px solid var(--line-hi,#2a3150);border-radius:10px;padding:10px 12px;font-size:16px}",
    ".pl-unlock input[type=email]:focus{outline:2px solid var(--cyan,#19e3ff);outline-offset:1px}",
    ".pl-unlock button,.pl-unlock .plu-discord{flex:0 0 auto;min-height:48px;padding:10px 18px;border:0;border-radius:10px;background:var(--magenta,#ff2fc0);color:#fff;font-weight:700;font-size:15px;letter-spacing:.06em;text-transform:uppercase;cursor:pointer;box-shadow:0 0 22px rgba(255,47,192,.45);font-family:var(--f-display,inherit)}",
    ".pl-unlock button:disabled{opacity:.6;cursor:progress}",
    ".pl-unlock .plu-discord{display:flex;align-items:center;justify-content:center;width:100%;box-sizing:border-box;text-decoration:none;background:var(--cyan,#19e3ff);color:#07090e;box-shadow:0 0 22px rgba(25,227,255,.4);text-align:center;line-height:1.25}",
    ".pl-unlock .hp{position:absolute;left:-9999px;width:1px;height:1px;opacity:0}",
    ".pl-unlock [data-ts]:empty{display:none}.pl-unlock [data-ts]{margin:10px 0 0}",
    ".pl-unlock .plu-msg{margin:8px 0 0;font-size:13.5px;color:var(--cyan,#19e3ff)}.pl-unlock .plu-msg:empty{display:none}",
    ".pl-unlock .plu-fine{margin:8px 0 0;font-size:12px;color:var(--muted,#8a96ab)}",
    ".pl-unlock .plu-fine a{display:inline!important;padding:0!important;color:var(--cyan,#19e3ff)}",
    "@media (max-width:480px){.pl-unlock .plu-row button{flex-basis:100%}}",
  ].join("");

  var cardEl = null;
  function buildCard() {
    var d = document.createElement("div");
    d.className = "pl-unlock";
    d.setAttribute("role", "region");
    d.setAttribute("aria-label", "Unlock the free board");
    var src = "free-board" + location.pathname.replace(/\/+$/, "").replace(/\//g, ":");
    d.innerHTML =
      '<p class="plu-eyebrow">🔒 Free · no card needed</p>' +
      '<h3 class="plu-title">' + esc(HEADLINE) + "</h3>" +
      '<p class="plu-sub">' + esc(SUBTEXT) + "</p>" +
      '<form class="plu-form" action="/api/subscribe" method="post" data-unlock novalidate>' +
      '<div class="plu-row"><input type="email" name="email" required maxlength="254" placeholder="you@example.com" autocomplete="email" inputmode="email" aria-label="Email address">' +
      '<button type="submit">Unlock free board</button></div>' +
      '<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
      '<input type="hidden" name="source" value="' + esc(src.slice(0, 60)) + '">' +
      '<div data-ts></div><p class="plu-msg" role="status" aria-live="polite"></p>' +
      '<p class="plu-fine">Free. Unsubscribe any time. 18+. <a href="/privacy">Privacy</a></p></form>';
    d.querySelector("form").addEventListener("submit", function (e) {
      e.preventDefault();
      var f = e.target, m = f.querySelector(".plu-msg"), b = f.querySelector("button");
      b.disabled = true; m.textContent = "Unlocking…";
      submit(f).then(function (j) {
        b.disabled = false;
        if (!j.ok) { m.textContent = j.error || "Something went wrong. Please try again."; if (j.field) f.email.focus(); }
      });
    });
    return d;
  }
  function doneHtml() {
    return '<p class="plu-eyebrow">✓ Board unlocked on this device</p>' +
      '<a class="plu-discord" href="' + DISCORD + '" target="_blank" rel="noopener noreferrer">' + esc(DONE_BTN) + "</a>" +
      '<p class="plu-fine">Your free Discord link is on its way to your inbox too.</p>';
  }

  var observer = null, timer = null, active = false;
  function visible(el) { return !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length); }
  // Injury watch controls on a locked game leave the tab order too (CSS pointer-events only stops taps/clicks).
  var INJ_CTRL = ".injury-watch-more,.injury-watch-sum,.pf-injchip,.pf-inj-more,.mc-inj > summary";
  function injuryTeaser(el, locked) {
    if (!el.querySelectorAll) return;
    el.querySelectorAll(INJ_CTRL).forEach(function (b) {
      var mine = b.hasAttribute("data-pl-lock");
      if (locked && !mine) {
        b.setAttribute("data-pl-lock", b.hasAttribute("tabindex") ? b.getAttribute("tabindex") : "");
        b.setAttribute("tabindex", "-1");
        b.setAttribute("aria-disabled", "true");
      } else if (!locked && mine) {
        var prev = b.getAttribute("data-pl-lock");
        if (prev) b.setAttribute("tabindex", prev); else b.removeAttribute("tabindex");
        b.removeAttribute("aria-disabled");
        b.removeAttribute("data-pl-lock");
      }
    });
  }
  function clearLocks() {
    TYPES.forEach(function (t) {
      var cls = "pl-lock-" + t.id;
      document.querySelectorAll("." + cls).forEach(function (el) { el.classList.remove(cls); injuryTeaser(el, false); });
    });
  }
  function apply() {
    timer = null;
    if (!active) return;
    if (observer) observer.disconnect();
    var firstLocked = null;
    TYPES.forEach(function (t) {
      var cls = "pl-lock-" + t.id, free = {};
      document.querySelectorAll(t.sel).forEach(function (el) {
        if (el.closest(".pl-unlock-wrap") || t.skip(el)) { el.classList.remove(cls); injuryTeaser(el, false); return; }
        var sp = t.sport(el) || "x", k = t.key(el) || "";
        var list = free[sp] || (free[sp] = []);
        if (list.indexOf(k) < 0 && list.length < FREE_PER_SPORT) list.push(k);
        var locked = list.indexOf(k) < 0;
        el.classList.toggle(cls, locked);
        injuryTeaser(el, locked);
        if (locked && t.card !== false && !firstLocked && visible(el)) firstLocked = el;
      });
    });
    placeCard(firstLocked);
    if (observer) observer.observe(document.body, { childList: true, subtree: true });
  }
  function placeCard(before) {
    var wrap = cardEl && cardEl.parentNode && cardEl.parentNode.classList && cardEl.parentNode.classList.contains("pl-unlock-wrap") ? cardEl.parentNode : null;
    // Home page: the sign-up card under the top pick already asks for the email, so no second gate card there.
    if (before && isHome() && homeSignupShown()) before = null;
    if (!before) { if (wrap) wrap.remove(); return; }
    if (wrap && wrap.nextElementSibling === before) return; // already in place: keep typed email / widget
    if (!cardEl) cardEl = buildCard();
    var w = document.createElement(before.tagName === "LI" ? "li" : "div");
    w.className = "pl-unlock-wrap";
    if (wrap) wrap.remove();
    w.appendChild(cardEl);
    before.parentNode.insertBefore(w, before);
  }
  function homeSignupShown() {
    var els = document.querySelectorAll(".home-signup[data-home-signup]");
    for (var i = 0; i < els.length; i++) if (visible(els[i])) return true;
    return false;
  }
  function schedule() { if (!timer) timer = setTimeout(apply, 60); }

  function unlock() {
    store.set(KEY, "1");
    document.documentElement.classList.add("pl-unlocked");
    active = false;
    if (observer) { observer.disconnect(); observer = null; }
    clearLocks();
    if (cardEl) cardEl.innerHTML = doneHtml();
    refreshHome();
  }

  // ------------------------------------------------------------------ Live Member Desks strip (home page only)
  // Once the free board is unlocked on this device, the home sign-up card (desktop hero + phone home) is swapped
  // for a compact strip of the paid system: ProbaLab Members (13 Dec 2026: one system, not four desks), with its open
  // picks, settled W–L, units and ROI, plus the $29/mo Founding Pass CTA.
  // Never shown to a signed-in member (the sign-up card just goes); dismissable (remembered on this device).
  // Numbers come from /data/desks-summary.json: a static file written by tools/build_desks_summary.py from the
  // local desk snapshots and served by the CDN. No Supabase call from here, ever; if the file is missing or older
  // than 48 hours the strip shows desk names only.
  var WHOP_FOUNDING_URL = "https://whop.com/probalab-sports/probalab-all-access-founding-pass"; // = functions/_shared/membership.js
  var DESKS_KEY = "pl_bridge_dismissed"; // same key as the old upgrade bridge, so a past dismissal still holds
  var DESKS_URL = "/data/desks-summary.json";
  var DESKS_STALE_MS = 48 * 3600e3;
  var DESKS = [["probalab", "ProbaLab Members"]];
  var DESKS_CSS = [
    ".pl-desks{position:relative;margin:14px 0 4px;padding:14px 44px 14px 16px;border:1px solid var(--line-hi,#2a3150);border-left:3px solid var(--magenta,#ff2fc0);border-radius:12px;",
    "background:linear-gradient(120deg,rgba(255,47,192,.08),rgba(25,227,255,.05) 60%);color:var(--ink,#e8ecf5)}",
    ".pl-desks .pld-eyebrow{margin:0 0 4px;font:600 var(--text-sm,13px) var(--f-body,system-ui,sans-serif);letter-spacing:0;text-transform:none;color:var(--cyan,#19e3ff)}",
    ".pl-desks .pld-title{margin:0 0 10px;font:700 16px/1.3 var(--f-display,inherit)}",
    ".pl-desks .pld-list{list-style:none;margin:0 0 10px;padding:0;display:grid;gap:6px}",
    ".pl-desks .pld-list li{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:2px 10px;padding:7px 10px;border-radius:8px;background:rgba(7,8,15,.45);font-size:13.5px}",
    ".pl-desks .pld-list b{font-weight:700}.pl-desks .pld-beta{margin-left:6px;font:600 var(--text-sm,13px) var(--f-body,system-ui,sans-serif);letter-spacing:0;text-transform:none;color:var(--orange,#ffb020)}",
    ".pl-desks .pld-stat{font:var(--text-sm,13px) var(--f-body,system-ui,sans-serif);font-variant-numeric:tabular-nums;color:var(--muted,#8a96ab)}.pl-desks .pld-stat .pos{color:var(--green,#2ee59d)}.pl-desks .pld-stat .neg{color:var(--red,#ff5470)}",
    ".pl-desks .pld-stat:empty{display:none}",
    ".pl-desks .plb-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px}",
    ".pl-desks .plb-go{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:10px;background:var(--magenta,#ff2fc0);color:#fff;font:700 14px var(--f-display,inherit);letter-spacing:.05em;text-transform:uppercase;text-decoration:none}",
    ".pl-desks .plb-more{color:var(--cyan,#19e3ff);font-size:14px}",
    ".pl-desks .plb-fine{margin:8px 0 0;font-size:12px;color:var(--muted,#8a96ab)}",
    ".pl-desks .plb-x{position:absolute;top:6px;right:6px;width:36px;height:36px;border:0;border-radius:8px;background:none;color:var(--muted,#8a96ab);font:20px/1 var(--f-body,system-ui,sans-serif);cursor:pointer}",
    ".pl-desks .plb-x:hover,.pl-desks .plb-x:focus-visible{color:var(--ink,#fff);background:rgba(255,255,255,.06)}",
    "@media (max-width:560px){.pl-desks .plb-go{flex:1 1 100%;justify-content:center}}",
  ].join("");
  function desksHtml() {
    return '<button type="button" class="plb-x" aria-label="Dismiss">×</button>' +
      '<p class="pld-eyebrow">✓ Free board unlocked · ProbaLab Members</p>' +
      '<p class="pld-title">Want the priced picks? The ProbaLab System</p>' +
      '<ul class="pld-list">' + DESKS.map(function (d) {
        return '<li data-desk="' + esc(d[0]) + '"><span><b>' + esc(d[1]) + "</b>" + (d[2] ? '<span class="pld-beta">' + esc(d[2]) + "</span>" : "") +
          '</span><span class="pld-stat" data-desk-stat="' + esc(d[0]) + '"></span></li>';
      }).join("") + "</ul>" +
      '<div class="plb-row"><a class="plb-go" href="' + WHOP_FOUNDING_URL + '" target="_blank" rel="noopener noreferrer" data-whop-cta="home-desks">Join Founding Pass — $29/mo</a>' +
      '<a class="plb-more" href="/members">See ProbaLab Members →</a></div>' +
      '<p class="plb-fine">Every settled pick on the record + Discord pick &amp; result alerts. 10 founding spots. No guaranteed winners. 18+.</p>';
  }
  /** "25 open · 146–52 · +0.1u · ROI +9.8%" from one desk row of desks-summary.json ("" when there is nothing to show). */
  function deskStatHtml(d) {
    if (!d) return "";
    var parts = [];
    if (d.open > 0) parts.push(esc(d.open) + " open");
    if (d.w != null && d.l != null && d.w + d.l > 0) parts.push(esc(d.w) + "–" + esc(d.l));
    if (typeof d.units === "number" && isFinite(d.units) && d.w + d.l > 0) {
      var u = Math.round(d.units * 10) / 10;
      parts.push('<span class="' + (u >= 0 ? "pos" : "neg") + '">' + (u > 0 ? "+" : u < 0 ? "−" : "") + Math.abs(u).toFixed(1) + "u</span>");
    }
    if (typeof d.roi_pct === "number" && isFinite(d.roi_pct) && d.w + d.l > 0) {
      parts.push('<span class="' + (d.roi_pct >= 0 ? "pos" : "neg") + '">ROI ' + (d.roi_pct > 0 ? "+" : d.roi_pct < 0 ? "−" : "") + Math.abs(d.roi_pct).toFixed(1) + "%</span>");
    }
    return parts.join(" · ");
  }
  var desksData = null;
  function loadDesks() {
    if (desksData) return desksData;
    desksData = (typeof fetch === "function" ? fetch(DESKS_URL) : Promise.reject(new Error("no fetch")))
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) {
        var t = j && Date.parse(j.generated_at);
        if (!j || !Array.isArray(j.desks) || !isFinite(t) || now() - t > DESKS_STALE_MS) return null;
        return j;
      })
      .catch(function () { return null; });
    return desksData;
  }
  function fillDesks(el) {
    loadDesks().then(function (j) {
      if (!j || !el.querySelectorAll) return;
      el.querySelectorAll("[data-desk-stat]").forEach(function (s) {
        var id = s.getAttribute("data-desk-stat");
        s.innerHTML = deskStatHtml(j.desks.filter(function (d) { return d.id === id; })[0]);
      });
    });
  }
  var isHome = function () { var p = location.pathname; return p === "/" || p === "/index.html"; };
  /** What the home sign-up slot shows: "member" (nothing), "desks" (the strip), "hidden" (dismissed) or "signup". */
  function homeState() {
    if (memberSession()) return "member";
    if (store.get(KEY) !== "1") return "signup";
    return store.get(DESKS_KEY) === "1" ? "hidden" : "desks";
  }
  function desksEligible() { return isHome() && homeState() === "desks"; }
  var desksEls = {};
  function desksEl(where) {
    if (desksEls[where]) return desksEls[where];
    if (!document.getElementById("pl-desks-css")) {
      var st = document.createElement("style");
      st.id = "pl-desks-css";
      st.textContent = DESKS_CSS;
      document.head.appendChild(st);
    }
    var b = document.createElement("aside");
    b.id = where === "phone-home" ? "plDesksPhone" : "plDesks";
    b.className = "pl-desks";
    b.setAttribute("aria-label", "ProbaLab Members");
    b.innerHTML = desksHtml();
    b.querySelector(".plb-x").addEventListener("click", function () { store.set(DESKS_KEY, "1"); refreshHome(); });
    fillDesks(b);
    desksEls[where] = b;
    return b;
  }
  /** Home page: once unlocked (or signed in) the "Unlock the full free board" card has done its job, so it is
   *  swapped for the desks strip (or removed for members / after a dismiss). Called by the desktop home
   *  (index.html mountHomeSignup), the phone home (phone.js) and after an unlock. */
  function refreshHome() {
    if (!isHome()) return;
    var st = homeState();
    if (st === "signup") return;
    document.querySelectorAll(".home-signup[data-home-signup], .pl-desks").forEach(function (el) {
      var where = el.getAttribute("data-home-signup") || (el.id === "plDesksPhone" ? "phone-home" : "home-top-pick");
      if (st === "desks") { var d = desksEl(where); if (d !== el) el.replaceWith(d); }
      else el.remove();
    });
  }

  function start() {
    refreshHome();
    if (isUnlocked() || !PATH_OK.test(location.pathname)) return;
    var st = document.createElement("style");
    st.id = "pl-gate-css";
    st.textContent = CSS;
    document.head.appendChild(st);
    active = true;
    observer = new MutationObserver(schedule);
    apply();
    window.addEventListener("resize", schedule);
    window.addEventListener("hashchange", schedule);
  }

  window.PLSignup = { submit: submit, loadTurnstile: loadTurnstile };
  window.PLGate = { unlock: unlock, isUnlocked: isUnlocked, apply: function () { if (active) apply(); }, FREE_PER_SPORT: FREE_PER_SPORT, PATH_OK: PATH_OK, desksEligible: desksEligible, refreshHome: refreshHome, homeState: homeState, isMember: memberSession, deskStatHtml: deskStatHtml };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();

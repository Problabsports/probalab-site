// NBA injury watch: driven only by public feed fields injury_warning + injury_note.
// If those keys are absent, show nothing. Light colours are never changed here.
// The amber "Injury watch" label + note are visible without tapping; "more" opens the full note.

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const EXCERPT_MAX = 96;

/** How many players a feed injury note names: "Barnes, Quickley and Murray-Boyles are uncertain (GTD)." → 3;
 *  "Key players uncertain: A (Questionable), B (Out)" → 2. 0 when the note names nobody we can count. */
export function injuryCount(note) {
  const t = String(note || "").replace(/^⚠️\s*/u, "").trim();
  let n = 0;
  for (const sent of t.split(/[.;]\s+|\n/)) {
    const m = sent.match(/^(?:[A-Z]{2,4}:\s*)?(.+?)\s+(?:is|are)\s+(?:uncertain|out|doubtful|questionable|listed|a game-time)/i);
    if (m && !/:/.test(m[1]) && !/^key players?$/i.test(m[1].trim())) n += m[1].split(/\s*,\s*|\s+and\s+/).filter(Boolean).length;
  }
  if (!n) n = (t.match(/\((?:out|questionable|doubtful|gtd|day-to-day|game-time)[^)]*\)/gi) || []).length;
  return n;
}
export const injuryCountLabel = (n) => (n > 0 ? `${n} key injur${n === 1 ? "y" : "ies"}` : "Injury watch");

/** Strip a leading warning glyph the feed sometimes prefixes. */
function cleanNote(note) {
  return String(note ?? "").replace(/^⚠️\s*/u, "").trim();
}

/** @returns {{ text: string, more: boolean }} */
export function injuryExcerpt(note, max = EXCERPT_MAX) {
  const t = cleanNote(note);
  if (!t) return { text: "Key players are uncertain.", more: false };
  if (t.length <= max) return { text: t, more: false };
  let cut = t.slice(0, max);
  const sp = cut.lastIndexOf(" ");
  if (sp > Math.floor(max * 0.55)) cut = cut.slice(0, sp);
  return { text: cut.replace(/[.,;:]\s*$/, ""), more: true };
}

/** @returns {{ note: string } | null} */
export function injuryOf(g) {
  if (!g || typeof g !== "object") return null;
  if (!Object.prototype.hasOwnProperty.call(g, "injury_warning")) return null;
  if (!g.injury_warning) return null;
  const note = cleanNote(g.injury_note == null ? "" : String(g.injury_note));
  return { note: note || "Key players are uncertain." };
}

/**
 * Prominent amber Injury watch block: label always visible, note inline (excerpt + more when long).
 * Light colours stay unchanged — this sits beside / under the chip.
 */
export function injuryBadge(g) {
  const info = injuryOf(g);
  if (!info) return "";
  const { text, more } = injuryExcerpt(info.note);
  // Long lists collapse to one compact toggle badge ("⚠️ 3 key injuries ▾"); the full note opens in the popover
  // (/injury-warning.js). Rows sit inside links, so this stays a button (anchor-safe) rather than <details>.
  if (more) {
    return `<span class="injury-watch injury-watch-compact" role="note"><span class="injury-watch-label">⚠️ ${esc(injuryCountLabel(injuryCount(info.note)))}</span>` +
      `<button type="button" class="injury-warn-btn injury-watch-more" data-injury-note="${esc(info.note)}" aria-expanded="false" aria-label="Show the full injury watch note">▾</button></span>`;
  }
  return `<span class="injury-watch" role="note"><span class="injury-watch-label">⚠️ Injury watch</span><span class="injury-watch-note">${esc(text)}</span></span>`;
}

// ---------------------------------------------------------------- Fair price warning pills (18 Dec 2026)
// When key players are ruled out or uncertain, the fair price can look much shorter than the market. The win % and fair
// price always stay visible; a pill under Fair price says why to wait. Red: key players ruled out (Out / IR /
// suspended). Amber: questionable, doubtful, day-to-day or game-time. Both can show, red first.
// ES5 on purpose: the same code is in phone-core.js; tests/injury-pills.test.mjs checks they agree.
var PILL_OUT = /^(out|ruled out|injured reserve|ir|suspended|suspension)$/i;
var PILL_Q = /questionable|doubtful|day-to-day|day to day|dtd|gtd|game-time|game time|uncertain|^q$|^d$/i;
/** { out: [names], outAny, questionable } from an injury note, or null with no note. */
export function injuryPills(note) {
  var t = String(note == null ? "" : note).replace(/^⚠️?\s*/, "").trim();
  if (!t) return null;
  var out = [], outAny = false, q = false, seen = false, m;
  var re = /([A-Z][^,:;()]*?)\s*\(([^)]+)\)/g; // "Name (Out)" / "Name (Questionable, 31 min)"
  while ((m = re.exec(t))) {
    var who = m[1].trim(), st = m[2].split(",")[0].trim();
    if (PILL_OUT.test(st)) { seen = outAny = true; if (out.indexOf(who) < 0) out.push(who); }
    else if (PILL_Q.test(st)) { seen = q = true; }
  }
  if (!seen) { // prose: "Barnes is out", "Barnes and Quickley are uncertain"
    outAny = /\bruled out\b|\b(?:is|are) out\b/i.test(t);
    q = /\b(?:uncertain|questionable|doubtful|day-to-day|game-time|gtd)\b/i.test(t) || !outAny;
  }
  return { out: out, outAny: outAny, questionable: q };
}
/** The pills, red first: [{ level: "out" | "questionable", text }]. [] with no note. */
export function injuryPillTexts(note) {
  var p = injuryPills(note), res = [];
  if (!p) return res;
  if (p.outAny) res.push({ level: "out", text: "Key players ruled out" + (p.out.length && p.out.length <= 3 ? ": " + p.out.join(", ") : "") + ". Fair price may not be valid until refreshed." });
  if (p.questionable) res.push({ level: "questionable", text: "Key players questionable. Fair price pending final lineup." });
  return res;
}
/** The pills as HTML; cls is the class prefix ("inj-pill" → inj-pill inj-pill-out). "" with no note. */
export function injuryPillsHtml(note, cls) {
  var c = cls || "inj-pill";
  return injuryPillTexts(note).map(function (x) {
    return '<p class="' + c + " " + c + "-" + x.level + '" role="note">' + esc(x.text) + "</p>";
  }).join("");
}

/**
 * Preview-only demo: when the feed has not shipped injury_* keys yet, mark MEM@TOR
 * so the preview branch can be visually checked. Never runs once any game carries the key,
 * and never on production hostnames.
 */
export function applyInjuryPreviewDemo(games, hostname) {
  if (!Array.isArray(games) || !hostname) return;
  if (!/preview-injury-(warning|prominent)/i.test(hostname)) return;
  if (games.some((g) => g && Object.prototype.hasOwnProperty.call(g, "injury_warning"))) return;
  for (const g of games) {
    if (String(g?.game_id) !== "401909955") continue;
    g.injury_warning = true;
    g.injury_note = "Barnes, Quickley and Murray-Boyles are uncertain (GTD).";
  }
}

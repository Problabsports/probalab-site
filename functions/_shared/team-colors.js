// Team identity for the matchup cards (Phase 2.1, Dec 2026): each team's real primary colour and a 2–3 letter
// monogram, keyed by the codes our feeds use. No logo files, no external requests. Re-exported by teams.js.
// Feeds disagree on a few codes (NHL "LAK" vs "LA", NBA "UTAH" vs "UTA"), so both spellings are listed.

export const TEAM_COLORS = {
  nba: {
    ATL: "#E03A3E", BOS: "#007A33", BKN: "#000000", CHA: "#1D1160", CHI: "#CE1141", CLE: "#860038", DAL: "#00538C",
    DEN: "#0E2240", DET: "#C8102E", GS: "#1D428A", HOU: "#CE1141", IND: "#002D62", LAC: "#C8102E", LAL: "#552583",
    MEM: "#5D76A9", MIA: "#98002E", MIL: "#00471B", MIN: "#0C2340", NO: "#0C2340", NY: "#006BB6", OKC: "#007AC1",
    ORL: "#0077C0", PHI: "#006BB6", PHX: "#1D1160", POR: "#E03A3E", SAC: "#5A2D81", SA: "#C4CED4", TOR: "#CE1141",
    UTAH: "#4E008E", WSH: "#002B5C",
  },
  nfl: {
    ARI: "#97233F", ATL: "#A71930", BAL: "#241773", BUF: "#00338D", CAR: "#0085CA", CHI: "#0B162A", CIN: "#FB4F14",
    CLE: "#311D00", DAL: "#003594", DEN: "#FB4F14", DET: "#0076B6", GB: "#203731", HOU: "#03202F", IND: "#002C5F",
    JAX: "#006778", KC: "#E31837", LAC: "#0080C6", LAR: "#003594", LV: "#A5ACAF", MIA: "#008E97", MIN: "#4F2683",
    NE: "#002244", NO: "#D3BC8D", NYG: "#0B2265", NYJ: "#125740", PHI: "#004C54", PIT: "#FFB612", SEA: "#002244",
    SF: "#AA0000", TB: "#D50A0A", TEN: "#4B92DB", WSH: "#5A1414",
  },
  nhl: {
    ANA: "#F47A38", BOS: "#FFB81C", BUF: "#003087", CGY: "#C8102E", CAR: "#CC0000", CHI: "#CF0A2C", COL: "#6F263D",
    CBJ: "#002654", DAL: "#006847", DET: "#CE1126", EDM: "#FF4C00", FLA: "#C8102E", LAK: "#A2AAAD", MIN: "#154734",
    MTL: "#AF1E2D", NSH: "#FFB81C", NJD: "#CE1126", NYI: "#00539B", NYR: "#0038A8", OTT: "#DA1A32", PHI: "#F74902",
    PIT: "#FCB514", SJS: "#006D75", SEA: "#99D9D9", STL: "#002F87", TBL: "#002868", TOR: "#00205B", UTA: "#71AFE5",
    VAN: "#00205B", VGK: "#B4975A", WSH: "#C8102E", WPG: "#041E42",
  },
};
// Alternate codes some files use
Object.assign(TEAM_COLORS.nba, { UTA: TEAM_COLORS.nba.UTAH, WAS: TEAM_COLORS.nba.WSH, GSW: TEAM_COLORS.nba.GS, NOP: TEAM_COLORS.nba.NO, NYK: TEAM_COLORS.nba.NY, SAS: TEAM_COLORS.nba.SA, BRK: TEAM_COLORS.nba.BKN, PHO: TEAM_COLORS.nba.PHX });
Object.assign(TEAM_COLORS.nfl, { WAS: TEAM_COLORS.nfl.WSH, JAC: TEAM_COLORS.nfl.JAX, LA: TEAM_COLORS.nfl.LAR });
Object.assign(TEAM_COLORS.nhl, { LA: TEAM_COLORS.nhl.LAK, NJ: TEAM_COLORS.nhl.NJD, SJ: TEAM_COLORS.nhl.SJS, TB: TEAM_COLORS.nhl.TBL, UTAH: TEAM_COLORS.nhl.UTA });

// The monogram printed on the shield: the league's own short code (three letters where the league uses three).
const MONO = {
  nba: { GS: "GSW", NO: "NOP", NY: "NYK", SA: "SAS", UTAH: "UTA", WSH: "WAS" },
  nfl: {},
  nhl: { LA: "LAK", NJ: "NJD", SJ: "SJS", TB: "TBL", UTAH: "UTA" },
};

const NEUTRAL = "#2B3A52";

/** "#RRGGBB" primary colour for a team code (any case), or a neutral slate when unknown. */
export function teamColor(sport, code) {
  const m = TEAM_COLORS[String(sport || "").toLowerCase()];
  const c = m && m[String(code || "").toUpperCase()];
  return c || NEUTRAL;
}

/** Shield monogram: the league code, else up to three initials of the name. */
export function teamMonogram(sport, code, name) {
  const s = String(sport || "").toLowerCase(), k = String(code || "").toUpperCase();
  if (/^[A-Z0-9]{2,4}$/.test(k)) return (MONO[s] && MONO[s][k]) || k.slice(0, 3);
  const w = String(name || "").replace(/[^A-Za-z0-9 ]/g, " ").trim().split(/\s+/).filter(Boolean);
  if (!w.length) return "?";
  return (w.length === 1 ? w[0].slice(0, 3) : w.slice(0, 3).map((x) => x[0]).join("")).toUpperCase();
}

/** Ink for text on a team colour: dark on light colours (Spurs silver, Steelers gold), white otherwise. */
export function inkOn(hex) {
  const h = String(hex || "").replace("#", "");
  if (!/^[0-9a-f]{6}$/i.test(h)) return "#FFFFFF";
  const lin = (i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4);
  return L > 0.36 ? "#07090E" : "#FFFFFF";
}

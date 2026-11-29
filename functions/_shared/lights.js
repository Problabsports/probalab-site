// Lights: every cut-off, label, colour and range text the site shows comes from /lights.json (single source of truth),
// read here through /lights.mjs: generated from lights.json by tools/build_lights.mjs and checked by tests/lights.test.mjs
// (plain ESM, so every Pages build can bundle it; JSON import attributes are not supported by all builders).
import L, { data as LIGHTS_JSON } from "../../lights.mjs";

export { L };
export const LIGHTS = LIGHTS_JSON;
export const {
  order, label, labelLong, colour, emoji, gameSports, sportCfg, gameLight, shownLight, bestValueTag, propsLight,
  rangeText, scaleText, keyText, greenSummary, orangeSummary, bestValueSports, bestValueMinP, bestValueText,
  propsText, isTip, pctText, shown, chanceText,
} = L;

// Sports named in public light-key copy (29 Nov 2026): core sports plus EPL (beta). Championship and tennis are paused,
// so their cut-offs stay in lights.json (historical grading) but are not shown. Same list as phone-core.js KEY_SPORTS.
export const KEY_SPORTS = ["nba", "nfl", "nhl"]; // EPL hidden 29 Nov 2026 (its 55% cut-off stays in lights.json)
export const keyGreenSummary = () => greenSummary({ sports: KEY_SPORTS });
export const keyOrangeSummary = () => orangeSummary({ sports: KEY_SPORTS });

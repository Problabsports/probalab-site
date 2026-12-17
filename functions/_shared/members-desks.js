// Visibility for members desks.
// 13 Dec 2026: ONE members system. ProbaLab Members (The ProbaLab System, desk id "probalab") is the only member desk.
// 18 Dec 2026: ProbaLab Members is the only desk for everyone, owner included. John's Tips, Closing Line Sniper,
// NFL Totals, NBA Price Gap and NHL Value are retired from the site: their old URLs 301 to /members and their static
// JSON files 404. Their Supabase snapshot rows are kept (RLS lets members read only 'probalab').
export const MEMBER_DESKS = ["probalab"];
export const RETIRED_DESKS = ["john", "sniper", "nfl-weather", "nhl-value", "nba-price-gap"];
export const OWNER_ONLY_DESKS = [];
export const OWNER_EMAILS = ["jwcobley@gmail.com"];
export const HIDDEN_SNAPSHOT_FILES = ["nhl-value.json", "nba-price-gap.json", "nfl-weather.json", "sniper.json"];
export const OWNER_COOKIE = "pl_owner_session";

export function canonicalDeskId(id) {
  const t = String(id || "").toLowerCase();
  return t === "nfl-totals" ? "nfl-weather" : t;
}

/** A desk the site knows: the live desk or a retired one (retired ids redirect, they never serve). */
export function isKnownDesk(id) {
  const t = canonicalDeskId(id);
  return MEMBER_DESKS.includes(t) || RETIRED_DESKS.includes(t) || OWNER_ONLY_DESKS.includes(t);
}

export function isRetiredDesk(id) {
  return RETIRED_DESKS.includes(canonicalDeskId(id));
}

export function isOwnerOnlyDesk(id) {
  return OWNER_ONLY_DESKS.includes(canonicalDeskId(id));
}

export function isMemberDesk(id) {
  return MEMBER_DESKS.includes(canonicalDeskId(id));
}

export function isHiddenSnapshotFile(name) {
  const file = String(name || "").toLowerCase().split("/").pop();
  return HIDDEN_SNAPSHOT_FILES.includes(file);
}

export function isOwnerEmail(email) {
  return OWNER_EMAILS.includes(String(email || "").trim().toLowerCase());
}

export function isOwnerAccount(email, role) {
  const r = String(role || "").trim().toLowerCase();
  return isOwnerEmail(email) || r === "owner" || r === "admin";
}

/** Only the ProbaLab desk, for members and the owner alike. */
export function canViewDesk(id, _isOwner) {
  return isMemberDesk(id);
}

export function desksFor(_isOwner) {
  return MEMBER_DESKS.slice();
}

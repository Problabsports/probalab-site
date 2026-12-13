// Visibility for members desks.
// 13 Dec 2026: ONE members system. ProbaLab Members (The ProbaLab System, desk id "probalab") is the only member desk.
// John's Tips, Closing Line Sniper and NFL Totals are retired from the public site: their pipelines keep running on the
// mini and the owner can still open them, but members and visitors are sent to /members (301, no broken links).
// Flip a desk from OWNER_ONLY_DESKS to MEMBER_DESKS to show it to members again.
export const MEMBER_DESKS = ["probalab"];
export const RETIRED_DESKS = ["john", "sniper", "nfl-weather"];
export const OWNER_ONLY_DESKS = ["john", "sniper", "nfl-weather", "nhl-value", "nba-price-gap"];
export const OWNER_EMAILS = ["jwcobley@gmail.com"];
export const HIDDEN_SNAPSHOT_FILES = ["nhl-value.json", "nba-price-gap.json", "nfl-weather.json"];
export const OWNER_COOKIE = "pl_owner_session";

export function canonicalDeskId(id) {
  const t = String(id || "").toLowerCase();
  return t === "nfl-totals" ? "nfl-weather" : t;
}

export function isKnownDesk(id) {
  const t = canonicalDeskId(id);
  return MEMBER_DESKS.includes(t) || OWNER_ONLY_DESKS.includes(t);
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

export function canViewDesk(id, isOwner) {
  const t = canonicalDeskId(id);
  if (isMemberDesk(t)) return true;
  return !!(isOwner && isOwnerOnlyDesk(t));
}

export function desksFor(isOwner) {
  return isOwner ? MEMBER_DESKS.concat(OWNER_ONLY_DESKS) : MEMBER_DESKS.slice();
}

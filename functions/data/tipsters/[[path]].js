// Tipster snapshot JSON. 18 Dec 2026: only probalab.json is served; the retired desks' files
// (nhl-value, nba-price-gap, nfl-weather, sniper) return 404 for everyone, owner included.
import { isHiddenSnapshotFile } from "../../_shared/members-desks.js";

function denied() {
  return new Response(JSON.stringify({ error: "not found" }), {
    status: 404,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" },
  });
}

export async function onRequestGet(ctx) {
  const parts = [].concat(ctx.params.path ?? []).filter(Boolean);
  if (parts.length !== 1) return denied();
  const file = String(parts[0] || "").toLowerCase();
  if (isHiddenSnapshotFile(file)) return denied();
  return ctx.env.ASSETS.fetch(new URL("/data/tipsters/" + file, ctx.request.url));
}

export const onRequestHead = async (ctx) => {
  const r = await onRequestGet(ctx);
  return new Response(null, { status: r.status, headers: r.headers });
};

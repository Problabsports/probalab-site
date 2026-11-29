// /tennis: paused (2026-11-28). Past results still redirect to /results?sport=tennis; everything else redirects
// home (29 Nov 2026). The old app (tennis.js) and lean hub stay in the repo for when tennis comes back.
import { handleSportRecordRequest } from "../_shared/record-pages.js";

export async function onRequestGet(ctx) {
  const rec = await handleSportRecordRequest(ctx, "tennis");
  if (rec) return rec;
  // 29 Nov 2026: everything else goes home (no stale boards). /tennis/results and /tennis/record(.csv) above still
  // redirect to the historical record. pausedSportPage() stays in _shared/paused.js for a return.
  return Response.redirect(new URL("/", ctx.request.url).toString(), 302);
}
export const onRequestHead = async (ctx) => { const r = await onRequestGet(ctx); return new Response(null, { status: r.status, headers: r.headers }); };

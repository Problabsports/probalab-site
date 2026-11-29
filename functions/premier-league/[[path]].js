// /premier-league*: alias of the hidden EPL section (29 Nov 2026). /premier-league/results and /record(.csv) reach the
// historical EPL record like /epl/results; every other path redirects home so no stale board is served.
import { handleSportRecordRequest } from "../_shared/record-pages.js";

export async function onRequestGet(ctx) {
  const rec = await handleSportRecordRequest(ctx, "epl");
  if (rec) return rec;
  return Response.redirect(new URL("/", ctx.request.url).toString(), 302);
}
export const onRequestHead = async (ctx) => { const r = await onRequestGet(ctx); return new Response(null, { status: r.status, headers: r.headers }); };

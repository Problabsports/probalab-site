// /epl: hidden (29 Nov 2026), the public site is NBA, NFL and NHL only. Past results still redirect to
// /results?sport=epl; everything else (hub, /epl/app, game and team pages) redirects home. The EPL hub, app
// (hidden-sports.js) and team pages stay in the repo: set EPL_HIDDEN = false to bring them back.
import { serveHidden } from "../_hidden/serve.js";
import { html, notFound } from "../_shared/site.js";
import { handleSportRecordRequest } from "../_shared/record-pages.js";
import { getInjuries, renderTeamIndex, renderTeamPage, resolveTeamSlug, eplDataFromFiles } from "../_shared/teams.js";

export const EPL_HIDDEN = true;
const home = (ctx) => Response.redirect(new URL("/", ctx.request.url).toString(), 302);
const asset = (ctx, p, d) => ctx.env.ASSETS.fetch(new URL(p, ctx.request.url)).then((r) => (r.ok ? r.json() : d)).catch(() => d);

export async function onRequestGet(ctx) {
  const rec = await handleSportRecordRequest(ctx, "epl");
  if (rec) return rec;
  if (EPL_HIDDEN) return home(ctx);
  const parts = [].concat(ctx.params.path ?? []).filter(Boolean);
  if (parts[0] === "team") {
    const [raw, grades, season] = await Promise.all([
      asset(ctx, "/data/epl-picks.json", []),
      asset(ctx, "/data/epl-grades.json", {}),
      asset(ctx, "/data/epl-season.json", { games: [] }),
    ]);
    const data = eplDataFromFiles(raw, grades, season);
    if (parts.length === 1) return html(renderTeamIndex("epl", data));
    if (parts.length === 2) {
      const hit = resolveTeamSlug("epl", data, parts[1]);
      if (!hit) return notFound();
      if (hit.redirect) return Response.redirect(new URL(hit.redirect, ctx.request.url).toString(), 301);
      data.injuries = await getInjuries(ctx, "epl");
      return html(renderTeamPage("epl", data, hit.team));
    }
    return notFound();
  }
  if (parts.length) return serveHidden(ctx, "epl");
  const { renderLeanHub } = await import("../_shared/sport-hubs.js");
  return html(await renderLeanHub(ctx, "epl"));
}
export const onRequestHead = async (ctx) => { const r = await onRequestGet(ctx); return new Response(null, { status: r.status, headers: r.headers }); };

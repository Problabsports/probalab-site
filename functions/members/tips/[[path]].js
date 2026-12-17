// /members/tips and /members/tips/:tipster
// [[path]] is an optional catch-all, so bare /members/tips hits this too.
// 18 Dec 2026: ProbaLab Members is the only desk, owner included. Retired desk URLs 301 to /members for everyone.
import { shell, html, notFound } from "../../_shared/site.js";
import { tipsDeskResponse } from "../../_shared/members-tips-desk.js";
import { canonicalDeskId, isMemberDesk, isRetiredDesk } from "../../_shared/members-desks.js";

export async function onRequestGet(ctx) {
  const parts = [].concat(ctx.params.path ?? []).filter(Boolean);
  const url = new URL(ctx.request.url);

  // Bare /members/tips → the ProbaLab desk (also ?tipster=probalab); any other ?tipster= → /members
  if (parts.length === 0) {
    const raw = url.searchParams.get("tipster");
    if (raw && !isMemberDesk(canonicalDeskId(raw))) return Response.redirect(new URL("/members", url).toString(), 302);
    return Response.redirect(new URL("/members/tips/probalab", url).toString(), 302);
  }

  if (parts.length !== 1) return notFound();
  const id = canonicalDeskId(parts[0]);
  if (isMemberDesk(id)) return tipsDeskResponse(shell, html, id);
  if (isRetiredDesk(id)) return Response.redirect(new URL("/members", url).toString(), 301);
  return notFound();
}

export const onRequestHead = async (ctx) => {
  const r = await onRequestGet(ctx);
  return new Response(null, { status: r.status, headers: r.headers });
};

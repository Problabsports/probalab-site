// Player props are paused (29 Nov 2026). Every /props* page (boards, player pages, /props/results and its CSV)
// redirects home so old links never render a stale board. The props code stays in the repo for a return:
// delete this file and functions/props/[[path]].js to switch the pages back on.
// Note: _redirects rules do not apply to Pages Functions routes, so the fallback lives here.
export const PROPS_PAUSED = true;

export function propsHome(request) {
  return new Response(null, {
    status: 302,
    headers: { location: new URL("/", request.url).toString(), "cache-control": "public, max-age=300", "x-robots-tag": "noindex" },
  });
}

export const onRequest = (ctx) => (PROPS_PAUSED ? propsHome(ctx.request) : ctx.next());

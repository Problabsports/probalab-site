import { refreshAll } from "./refresh.js";

function authorized(req, env) {
  const secret = env.FEED_REFRESH_SECRET;
  if (!secret) return false;
  const hdr = req.headers.get("authorization") || "";
  return hdr === `Bearer ${secret}`;
}

export default {
  async scheduled(_event, env) {
    const r = await refreshAll(env);
    if (!r.ok) console.log("feed-refresh", r.errors.join("; "));
  },

  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/health") return new Response("ok", { headers: { "cache-control": "no-store" } });
    if (url.pathname !== "/refresh" || (req.method !== "POST" && req.method !== "GET")) {
      return new Response("not found", { status: 404 });
    }
    if (!authorized(req, env)) return new Response("unauthorized", { status: 401 });
    const result = await refreshAll(env);
    return new Response(JSON.stringify(result), {
      status: result.ok ? 200 : 502,
      headers: { "content-type": "application/json", "cache-control": "no-store" },
    });
  },
};

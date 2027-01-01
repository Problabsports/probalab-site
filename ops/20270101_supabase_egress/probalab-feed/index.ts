// NOT YET DEPLOYED. Replacement source for the Supabase Edge Function probalab-feed.
// Default (no part, or part=full) still returns the full season so current readers keep working.
// After apply.sql, ?part=live and ?part=history call the smaller wrappers.
// Until apply.sql, those wrappers are missing and this function falls back to the full feed.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const url = new URL(req.url);
  const sport = (url.searchParams.get("sport") || "nba").toLowerCase();
  const part = (url.searchParams.get("part") || "full").toLowerCase();
  const nfl = sport === "nfl";
  const rpc =
    part === "live" ? (nfl ? "public_nfl_feed_live" : "public_feed_live")
    : part === "history" ? (nfl ? "public_nfl_feed_history" : "public_feed_history")
    : (nfl ? "public_nfl_feed" : "public_feed");

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_ANON_KEY") ?? "",
  );
  let { data, error } = await supabase.rpc(rpc);
  if (error && part !== "full") {
    ({ data, error } = await supabase.rpc(nfl ? "public_nfl_feed" : "public_feed"));
  }
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...cors, "content-type": "application/json" },
    });
  }
  return new Response(JSON.stringify(data), {
    headers: { ...cors, "content-type": "application/json" },
  });
});

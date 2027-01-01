# Split live vs finished feeds (NOT yet applied)

**Do not run these SQL files or deploy the edge function until the site PR is merged and the
Cloudflare KV cache is filling.** The site works with the current full-season `probalab-feed`.
Applying this pack later only shrinks each Supabase read.

Project: `zwdpsereqicvzbtfrrnd`. Nothing in this folder has been applied to the live database.

## Why
`public_feed()` / `public_nfl_feed()` return the whole season. About 89% of each payload is
finished games. After the site reads one global copy every 12 minutes, each of those reads is
still the full season until this pack is applied.

The wrappers below filter the JSON that `public_feed()` already returns. That cuts **Edge
Function egress** (function → Cloudflare). **PostgREST egress** (database → edge function) stays
the same until the inner queries of `public_feed()` / `public_nfl_feed()` are filtered by
`status`. Dump those definitions first; they are not in this repo.

## Apply later (SQL editor)
1. Save current definitions:
   ```sql
   select pg_get_functiondef('public.public_feed()'::regprocedure);
   select pg_get_functiondef('public.public_nfl_feed()'::regprocedure);
   ```
2. Run `apply.sql`.
3. Deploy `probalab-feed` from `probalab-feed/index.ts` (Supabase dashboard or CLI). Keep the
   default response as the full feed so older readers keep working. `?part=live` and
   `?part=history` are new.
4. Check:
   ```sql
   select jsonb_array_length(public_feed()->'games') as full_n,
          jsonb_array_length(public_feed_live()->'games') as live_n,
          jsonb_array_length(public_feed_history()->'games') as history_n;
   ```
5. Set the Worker variable `FEED_SPLIT=1` and redeploy `probalab-feed-refresh`.
6. Optional follow-up: edit `public_feed()` / `public_nfl_feed()` so the SQL itself returns only
   live or only finished rows. That is the change that cuts PostgREST egress.

## Rollback
Run `rollback.sql`, redeploy the previous `probalab-feed`, set `FEED_SPLIT=0`.

## NHL and discord-results (source not in this repo)
- `nhl-picks-feed` still returns the season from `nhl_predictions` (~558 rows). Recommended:
  return `status = 'pre'` **or** games from the last 3 days, and keep finished history on the
  site in `data/nhl-picks.json`. The GitHub Action already talks to `/api/nhl-picks-feed`.
- `discord-results` (cron every 15 minutes) is not in this repo. Recommended: read only games
  that finished since the last successful post, or the last 24 hours, instead of the full season
  feed.

-- NOT YET APPLIED. Do not run against production until the site PR is live and the owner is ready.
-- Adds JSON wrappers around the existing full-season feeds. Does not rewrite public_feed()
-- or public_nfl_feed(). Safe to run twice.

create or replace function public.public_feed_history()
returns jsonb
language sql
stable
as $$
  with f as (select public.public_feed()::jsonb as j)
  select jsonb_set(
    f.j,
    '{games}',
    coalesce((
      select jsonb_agg(g)
      from jsonb_array_elements(f.j->'games') g
      where g->>'status' = 'post'
    ), '[]'::jsonb)
  ) || jsonb_build_object('part', 'history')
  from f;
$$;

create or replace function public.public_feed_live()
returns jsonb
language sql
stable
as $$
  with f as (select public.public_feed()::jsonb as j)
  select jsonb_set(
    (f.j - 'players'),
    '{games}',
    coalesce((
      select jsonb_agg(g)
      from jsonb_array_elements(f.j->'games') g
      where coalesce(g->>'status', '') <> 'post'
         or (g->>'start_utc')::timestamptz > now() - interval '48 hours'
    ), '[]'::jsonb)
  ) || jsonb_build_object('part', 'live')
  from f;
$$;

create or replace function public.public_nfl_feed_history()
returns jsonb
language sql
stable
as $$
  with f as (select public.public_nfl_feed()::jsonb as j)
  select jsonb_set(
    f.j,
    '{games}',
    coalesce((
      select jsonb_agg(g)
      from jsonb_array_elements(f.j->'games') g
      where g->>'status' = 'post'
    ), '[]'::jsonb)
  ) || jsonb_build_object('part', 'history')
  from f;
$$;

create or replace function public.public_nfl_feed_live()
returns jsonb
language sql
stable
as $$
  with f as (select public.public_nfl_feed()::jsonb as j)
  select jsonb_set(
    f.j,
    '{games}',
    coalesce((
      select jsonb_agg(g)
      from jsonb_array_elements(f.j->'games') g
      where coalesce(g->>'status', '') <> 'post'
         or (g->>'start_utc')::timestamptz > now() - interval '48 hours'
    ), '[]'::jsonb)
  ) || jsonb_build_object('part', 'live')
  from f;
$$;

revoke all on function public.public_feed_live() from public;
revoke all on function public.public_feed_history() from public;
revoke all on function public.public_nfl_feed_live() from public;
revoke all on function public.public_nfl_feed_history() from public;
grant execute on function public.public_feed_live() to anon, authenticated, service_role;
grant execute on function public.public_feed_history() to anon, authenticated, service_role;
grant execute on function public.public_nfl_feed_live() to anon, authenticated, service_role;
grant execute on function public.public_nfl_feed_history() to anon, authenticated, service_role;

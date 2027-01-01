-- Rollback for apply.sql. Does not touch public_feed() or public_nfl_feed().
drop function if exists public.public_feed_live();
drop function if exists public.public_feed_history();
drop function if exists public.public_nfl_feed_live();
drop function if exists public.public_nfl_feed_history();

-- Members read only the ProbaLab desk. Owner/admin reads unchanged (is_tips_owner). service_role bypasses RLS (uploads unchanged).
-- Ship the site change first (members-lobby.js / members-tips-app.js read only id = 'probalab' for non-owners),
-- then apply this. Do NOT apply to production without John's OK.
begin;
drop policy if exists tips_page_snapshot_member_read on public.tips_page_snapshot;
create policy tips_page_snapshot_member_read on public.tips_page_snapshot
  for select to authenticated
  using (public.is_tips_member() and (public.is_tips_owner() or id = 'probalab'));
commit;

-- Rollback:
-- drop policy if exists tips_page_snapshot_member_read on public.tips_page_snapshot;
-- create policy tips_page_snapshot_member_read on public.tips_page_snapshot for select to authenticated
--   using (is_tips_member() and (is_tips_owner() or (id <> all (array['nhl-value','nba-price-gap','nba-price-gap-cloud']))));

-- Test on a Supabase branch or local "supabase db reset" (never production; rolls back):
-- begin;
-- insert into public.member_allowlist (email, role, active) values ('rls-test-member@example.invalid', 'member', true);
-- set local role authenticated;
-- select set_config('request.jwt.claims', '{"email":"rls-test-member@example.invalid","role":"authenticated"}', true);
-- select id from public.tips_page_snapshot order by id;                       -- expect exactly: probalab
-- select count(*) from public.tips_page_snapshot where id in ('latest','sniper','nfl-totals','nfl-weather','nhl-value','nba-price-gap');  -- expect 0
-- select set_config('request.jwt.claims', '{"email":"<owner email>","role":"authenticated"}', true);
-- select count(*) from public.tips_page_snapshot;                             -- expect every row
-- select set_config('request.jwt.claims', '{"email":"nobody@example.invalid","role":"authenticated"}', true);
-- select count(*) from public.tips_page_snapshot;                             -- expect 0
-- rollback;

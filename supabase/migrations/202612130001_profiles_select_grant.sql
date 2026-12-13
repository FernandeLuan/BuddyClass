-- Restore the minimum SQL privileges required for authenticated profile lookup.
-- Row-level security remains enabled and limits each user to their own row.
grant usage on schema public to authenticated;
grant select on table public.profiles to authenticated;

drop policy if exists "profiles_read_self_or_admin" on public.profiles;
create policy "profiles_read_self_or_admin" on public.profiles
for select
to authenticated
using (
  id = (select auth.uid())
  or (select public.is_admin())
);

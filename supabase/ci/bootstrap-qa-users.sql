-- Local-only Auth identities used to validate the production-style QA seed.
-- Executed only against the ephemeral Supabase instance in GitHub Actions.
-- Model a dashboard-created, auto-confirmed Auth user: invited_at is NULL, so
-- the application trigger intentionally does not create a Buddy Class profile.
do $bootstrap$
begin
  insert into auth.users (id, email, email_confirmed_at)
  values
    ('e9000000-0000-4000-8000-000000000001', 'qa-admin@buddyclass.invalid', now()),
    ('e9000000-0000-4000-8000-000000000002', 'qa-student@buddyclass.invalid', now())
  on conflict (id) do nothing;

  if exists (
    select 1 from public.profiles
    where email in ('qa-admin@buddyclass.invalid', 'qa-student@buddyclass.invalid')
  ) then
    raise exception 'QA profiles should be provisioned by the [QA] fixture seed, not by the uninvited-user Auth trigger.';
  end if;
end;
$bootstrap$;

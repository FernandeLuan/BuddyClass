-- LOCAL/CI ONLY: identities used by the ephemeral E2E fixture integration tests.
-- Abort unless the dedicated local CI administrator was provisioned first.
-- Model a dashboard-created, auto-confirmed Auth user: invited_at is NULL, so
-- the application trigger intentionally does not create a Buddy Class profile.
do $bootstrap$
begin
  if not exists (
    select 1 from auth.users
    where id = '00000000-0000-4000-8000-00000000c1a0'
      and email = 'ci-admin@buddyclass.invalid'
  ) then
    raise exception 'E2E identity bootstrap is restricted to the ephemeral CI Supabase database.';
  end if;
  insert into auth.users (id, email, email_confirmed_at)
  values
    ('e9000000-0000-4000-8000-000000000001', 'e2e-admin@buddyclass.invalid', now()),
    ('e9000000-0000-4000-8000-000000000002', 'e2e-student@buddyclass.invalid', now())
  on conflict (id) do nothing;

  if exists (
    select 1 from public.profiles
    where email in ('e2e-admin@buddyclass.invalid', 'e2e-student@buddyclass.invalid')
  ) then
    raise exception 'E2E profiles should be provisioned by the [E2E] fixture seed, not by the uninvited-user Auth trigger.';
  end if;
end;
$bootstrap$;

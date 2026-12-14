-- Local-only Auth identities for testing the QA fixture SQL.
-- Executed only by database-integration.yml against its ephemeral Supabase instance.
do $bootstrap$
begin
  insert into auth.users (id, email, invited_at)
  values
    ('e9000000-0000-4000-8000-000000000001', 'qa-admin@buddyclass.invalid', now()),
    ('e9000000-0000-4000-8000-000000000002', 'qa-student@buddyclass.invalid', now())
  on conflict (id) do nothing;

  if not exists (select 1 from public.profiles where email = 'qa-admin@buddyclass.invalid') then
    raise exception 'Local QA administrator profile was not created by the Auth trigger.';
  end if;
  if not exists (select 1 from public.profiles where email = 'qa-student@buddyclass.invalid') then
    raise exception 'Local QA student profile was not created by the Auth trigger.';
  end if;
end;
$bootstrap$;

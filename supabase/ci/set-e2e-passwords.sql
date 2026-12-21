-- LOCAL/CI ONLY. Set passwords on reserved test Auth users in the
-- disposable Supabase database started by database-integration.yml.
-- Never apply this file to a production or shared Supabase project.
do $e2e_passwords$
begin
  update auth.users
  set encrypted_password = extensions.crypt(
    'BuddyClass-CI-Admin-Only-2026!',
    extensions.gen_salt('bf')
  )
  where id = 'e9000000-0000-4000-8000-000000000001'
    and email = 'e2e-admin@buddyclass.invalid'
    and email_confirmed_at is not null;

  if not found then
    raise exception 'The disposable E2E administrator Auth identity was not found or is not confirmed.';
  end if;

  update auth.users
  set encrypted_password = extensions.crypt(
    'BuddyClass-CI-Student-Only-2026!',
    extensions.gen_salt('bf')
  )
  where id = 'e9000000-0000-4000-8000-000000000002'
    and email = 'e2e-student@buddyclass.invalid'
    and email_confirmed_at is not null;

  if not found then
    raise exception 'The disposable E2E student Auth identity was not found or is not confirmed.';
  end if;
end;
$e2e_passwords$;

-- Run manually in Supabase SQL Editor after creating the owner's Auth user.
-- Replace the placeholder with the exact email used in Supabase Authentication > Users.
-- This script does not create a password or an Auth identity.

do $$
declare
  v_admin_email text := lower(trim('SUBSTITUA_PELO_SEU_EMAIL'));
  v_admin_id uuid;
begin
  if v_admin_email = '' or v_admin_email = 'substitua_pelo_seu_email' then
    raise exception 'Replace SUBSTITUA_PELO_SEU_EMAIL before running this script.';
  end if;

  select u.id
    into v_admin_id
  from auth.users u
  where lower(u.email) = v_admin_email
  limit 1;

  if v_admin_id is null then
    raise exception 'No Supabase Auth user found for %. Create the Auth user first, then run this script again.', v_admin_email;
  end if;

  update public.profiles
     set role = 'admin',
         updated_at = now()
   where id = v_admin_id;

  if not found then
    raise exception 'Auth user exists, but the Buddy Class profile is missing. Check the on_auth_user_created trigger before promoting this account.';
  end if;

  raise notice 'Buddy Class administrator profile enabled for %.', v_admin_email;
end;
$$;

-- Expected verification:
-- select p.email, p.full_name, p.role
-- from public.profiles p
-- where lower(p.email) = lower('SUBSTITUA_PELO_SEU_EMAIL');

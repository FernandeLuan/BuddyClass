-- Promote the existing Buddy Class owner Auth user to administrator.
-- Run in the dedicated Buddy Class Supabase project SQL Editor.
-- This does not create an Auth user, change a password, or enable public sign-up.

do $$
declare
  v_admin_email text := lower(trim('SUBSTITUA_PELO_SEU_EMAIL'));
  v_admin_id uuid;
  v_full_name text;
begin
  if v_admin_email = '' or v_admin_email = 'substitua_pelo_seu_email' then
    raise exception 'Replace SUBSTITUA_PELO_SEU_EMAIL with the existing Auth email.';
  end if;

  select
    u.id,
    coalesce(
      nullif(trim(u.raw_user_meta_data ->> 'full_name'), ''),
      split_part(u.email, '@', 1)
    )
  into v_admin_id, v_full_name
  from auth.users u
  where lower(u.email) = v_admin_email
  limit 1;

  if v_admin_id is null then
    raise exception 'No Supabase Auth user found for %. Check Authentication > Users.', v_admin_email;
  end if;

  -- The Auth user may predate the profile trigger/migrations.
  -- Insert a missing profile or promote the existing one without replacing its name.
  insert into public.profiles (id, full_name, email, role)
  values (v_admin_id, v_full_name, v_admin_email, 'admin')
  on conflict (id) do update
    set role = 'admin',
        email = excluded.email,
        updated_at = now();

  raise notice 'Buddy Class administrator enabled for % (user id: %).', v_admin_email, v_admin_id;
end;
$$;

-- Verify the resulting role:
select id, email, full_name, role
from public.profiles
where id = (
  select id from auth.users
  where lower(email) = lower('SUBSTITUA_PELO_SEU_EMAIL')
  limit 1
);

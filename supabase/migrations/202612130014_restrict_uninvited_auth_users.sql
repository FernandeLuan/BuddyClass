-- Restrict Buddy Class profile provisioning to explicit administrator invitations.
--
-- Supabase OAuth can create an auth.users row on first Google sign-in. Previously,
-- handle_new_user() automatically created an active student profile for every new
-- Auth identity, which effectively enabled public registration inside Buddy Class.
--
-- inviteUserByEmail() sets auth.users.invited_at. Only those invited identities should
-- receive a student profile. Uninvited Auth identities remain without a Buddy Class
-- profile; the application rejects them and RLS denies access to student content.
--
-- Initial administrator provisioning remains supported: create the Auth identity in
-- Supabase Dashboard, then run the existing promote-initial-admin SQL operation.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.invited_at is null then
    return new;
  end if;

  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    coalesce(new.email, ''),
    'student'
  )
  on conflict (id) do nothing;

  -- Keep newly invited students out of the application until they accept
  -- the invitation. The confirmation trigger activates them afterward.
  insert into public.student_profiles (profile_id, account_status)
  values (new.id, 'invited')
  on conflict (profile_id) do nothing;

  return new;
end;
$$;

-- Revoke access from student profiles that were previously auto-created for
-- Auth identities without an administrator invitation. Administrator accounts
-- are intentionally excluded.
update public.student_profiles sp
set account_status = 'inactive'
from public.profiles p
join auth.users u on u.id = p.id
where sp.profile_id = p.id
  and p.role = 'student'
  and u.invited_at is null
  and sp.account_status = 'active';

-- New invitations remain pending until the student confirms the email invite.
-- The existing auth.users trigger still creates the profile and student_profiles row.
create or replace function public.activate_invited_student_after_confirmation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    update public.student_profiles
      set account_status = 'active'
      where profile_id = new.id and account_status = 'invited';
  end if;
  return new;
end;
$$;

drop trigger if exists auth_user_activated_student on auth.users;
create trigger auth_user_activated_student
after update of email_confirmed_at on auth.users
for each row
when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
execute function public.activate_invited_student_after_confirmation();

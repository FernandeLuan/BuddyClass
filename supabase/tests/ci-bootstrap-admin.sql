-- Local-only bootstrap identity used by the database integration workflow.
-- This file is executed only against the ephemeral Supabase DB in GitHub Actions.
-- It satisfies the demo-data migration's requirement for an existing administrator.
insert into auth.users (id, email, invited_at)
values (
  '00000000-0000-4000-8000-00000000c1a0',
  'ci-admin@buddyclass.invalid',
  now()
)
on conflict (id) do nothing;

update public.profiles
set role = 'admin'
where id = '00000000-0000-4000-8000-00000000c1a0';

do $$
begin
  if not exists (
    select 1 from public.profiles
    where id = '00000000-0000-4000-8000-00000000c1a0'
      and role = 'admin'
  ) then
    raise exception 'Failed to provision the local Buddy Class CI administrator.';
  end if;
end;
$$;

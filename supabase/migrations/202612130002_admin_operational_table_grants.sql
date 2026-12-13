-- Grant authenticated users the SQL privileges required by the teacher-facing pages.
-- This migration is applied automatically on pushes to main by GitHub Actions.
-- Row Level Security remains enabled on all three tables and still decides which
-- rows can be read or changed. These grants do not bypass RLS.

grant usage on schema public to authenticated;

grant select, insert, update, delete
  on table public.student_profiles
  to authenticated;

grant select, insert, update, delete
  on table public.classes
  to authenticated;

grant select, insert, update, delete
  on table public.class_sessions
  to authenticated;

-- The initial account profile used the email local-part as a temporary name.
-- Replace that placeholder with the teacher's display name without touching Auth.
update public.profiles
set full_name = 'Luan',
    updated_at = now()
where id = '707e2f55-75f8-460a-a890-eec2a3547def'
  and lower(trim(full_name)) = 'luan.fernande2001';

-- Read access for the administrator dashboard's correction queue.
-- RLS policies on both tables restrict these rows to admins or each student's own records.
grant select on table public.student_responses to authenticated;
grant select on table public.evaluation_attempts to authenticated;

-- Supporting indexes for the dashboard's time and correction-queue queries.
-- These indexes are additive and do not change row-level security or data.

create index if not exists class_sessions_starts_at_idx
  on public.class_sessions (starts_at);

create index if not exists evaluation_attempts_response_id_idx
  on public.evaluation_attempts (response_id);

create index if not exists student_profiles_active_status_idx
  on public.student_profiles (account_status)
  where account_status = 'active';

create index if not exists student_profiles_entry_date_idx
  on public.student_profiles (entry_date desc);

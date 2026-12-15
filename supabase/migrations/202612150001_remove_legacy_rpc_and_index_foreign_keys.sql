-- Remove the legacy activity RPC left behind by the module-based activity model.
-- The application uses create_module_activity_with_questions; this function
-- still references the retired unit_versions schema and has no client callers.
drop function if exists public.create_activity_with_items(
  uuid, text, text, text, text, timestamp with time zone, jsonb
);

-- Add indexes for foreign-key paths reported by Supabase's database linter.
-- payment_settings.updated_by is intentionally not indexed: payment_settings
-- is a singleton configuration row, so an index on this FK has no useful
-- selectivity or query benefit.
create index if not exists activity_release_batches_module_id_idx
  on public.activity_release_batches (module_id);

create index if not exists audit_logs_actor_id_idx
  on public.audit_logs (actor_id);

create index if not exists charges_schedule_id_idx
  on public.charges (schedule_id);

create index if not exists class_modules_module_id_idx
  on public.class_modules (module_id);

create index if not exists class_sessions_recurrence_rule_id_idx
  on public.class_sessions (recurrence_rule_id);

create index if not exists evaluation_attempts_created_by_idx
  on public.evaluation_attempts (created_by);

create index if not exists help_requests_enrollment_id_idx
  on public.help_requests (enrollment_id);

create index if not exists payment_records_confirmed_by_idx
  on public.payment_records (confirmed_by);

-- Composite indexes support the actual filtering and ordering patterns in the
-- admin/student finance and learning screens. These also cover their leading
-- foreign-key columns, so separate single-column indexes are unnecessary.
create index if not exists charges_student_due_date_idx
  on public.charges (student_id, due_date desc);

create index if not exists charges_due_date_idx
  on public.charges (due_date asc);

create index if not exists billing_schedules_student_id_idx
  on public.billing_schedules (student_id);

create index if not exists billing_schedules_student_next_due_idx
  on public.billing_schedules (student_id, next_due_date)
  where active = true;

create index if not exists student_responses_enrollment_activity_submitted_idx
  on public.student_responses (enrollment_id, activity_id, submitted_at desc);

create index if not exists evaluation_attempts_published_response_created_idx
  on public.evaluation_attempts (response_id, created_at desc)
  where published_at is not null;

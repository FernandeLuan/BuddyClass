-- Query indexes for the student and admin finance and learning views.
-- Existing indexes cover sessions, enrollments and the evaluation response FK.
begin;

create index if not exists charges_student_due_date_idx
  on public.charges (student_id, due_date desc);

create index if not exists charges_due_date_idx
  on public.charges (due_date asc);

create index if not exists billing_schedules_student_next_due_idx
  on public.billing_schedules (student_id, next_due_date)
  where active = true;

create index if not exists student_responses_activity_enrollment_submitted_idx
  on public.student_responses (activity_id, enrollment_id, submitted_at desc);

create index if not exists evaluation_attempts_published_response_created_idx
  on public.evaluation_attempts (response_id, created_at desc)
  where published_at is not null;

comment on index public.charges_student_due_date_idx is
  'Supports each student financial view filtering their charges and sorting by due date.';
comment on index public.billing_schedules_student_next_due_idx is
  'Supports active billing schedule lookup for one student ordered by next due date.';
comment on index public.student_responses_activity_enrollment_submitted_idx is
  'Supports the student activity view response lookup by released activity and active enrollment.';
comment on index public.evaluation_attempts_published_response_created_idx is
  'Supports retrieving published feedback for a response ordered by creation time.';

commit;

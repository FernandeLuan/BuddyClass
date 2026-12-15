-- The QA production seeder runs server-side with a Supabase secret key,
-- which maps to the service_role Postgres role. Secret keys bypass RLS, but
-- Postgres table grants are still required before the Data API can access a table.
--
-- Keep this grant list limited to tables the dedicated QA fixture lifecycle touches.
-- No grants are added to anon or authenticated, and RLS policies are unchanged.

grant usage on schema public to service_role;

grant select, insert, update, delete on table
  public.profiles,
  public.student_profiles,
  public.classes,
  public.courses,
  public.modules,
  public.class_modules,
  public.activities,
  public.activity_items,
  public.activity_item_keys,
  public.activity_release_batches,
  public.activity_release_batch_items,
  public.enrollments,
  public.class_sessions,
  public.charges,
  public.evaluation_attempts,
  public.student_responses,
  public.help_requests,
  public.payment_records,
  public.billing_schedules,
  public.billing_profiles,
  public.notifications,
  public.audit_logs,
  public.recurrence_rules
to service_role;

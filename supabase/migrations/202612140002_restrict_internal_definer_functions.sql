-- Restrict SECURITY DEFINER helpers to the roles that need them.
-- Trigger/event-trigger functions are invoked by PostgreSQL, not through PostgREST;
-- no API role should be able to call them directly.
revoke all on function public.activate_invited_student_after_confirmation()
  from public, anon, authenticated;
revoke all on function public.handle_new_user()
  from public, anon, authenticated;
revoke all on function public.notify_student_after_evaluation()
  from public, anon, authenticated;
revoke all on function public.notify_student_after_feedback()
  from public, anon, authenticated;
-- Some hosted Supabase projects add this event-trigger function outside the
-- repository migration history. Revoke it where present, without requiring it
-- to exist in local/ephemeral Supabase.
do $migration$
begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    execute 'revoke all on function public.rls_auto_enable() from public, anon, authenticated';
  end if;
end;
$migration$;

-- These SECURITY DEFINER predicates are required by RLS policies and protected
-- RPCs for signed-in sessions, but must not be callable without authentication.
revoke all on function public.is_active_student() from public, anon;
grant execute on function public.is_active_student() to authenticated;

revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Enforce student submission sequencing and restrict student-owned updates.
-- Apply after 202612120002_student_access_hardening.sql.

-- A student must submit attempts in order (1, then 2, then 3).
-- Direct inserts are revoked; the SECURITY DEFINER function validates ownership,
-- enrollment, release state, activity state, and the next attempt under a row lock.
create or replace function public.submit_student_response(
  p_enrollment_id uuid,
  p_activity_id uuid,
  p_response_text text
)
returns public.student_responses
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student_id uuid := (select auth.uid());
  v_next_attempt smallint;
  v_response public.student_responses;
begin
  if v_student_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_response_text is null or char_length(p_response_text) < 1
     or char_length(p_response_text) > 12000 then
    raise exception 'Response text must contain between 1 and 12000 characters'
      using errcode = '22023';
  end if;

  -- Serialize attempts for the same enrollment/activity pair.
  perform pg_advisory_xact_lock(
    hashtextextended(p_enrollment_id::text || ':' || p_activity_id::text, 0)
  );

  if not exists (
    select 1
    from public.enrollments e
    join public.activities a on a.id = p_activity_id and a.active = true
    join public.unit_versions uv on uv.id = a.unit_version_id
    join public.units u on u.id = uv.unit_id
    join public.unit_releases ur
      on ur.unit_id = u.id and ur.class_id = e.class_id
    join public.class_modules cm
      on cm.class_id = e.class_id and cm.module_id = u.module_id
    where e.id = p_enrollment_id
      and e.student_id = v_student_id
      and e.status = 'active'
  ) then
    raise exception 'Activity is not available for this active enrollment'
      using errcode = '42501';
  end if;

  select coalesce(max(r.attempt_number), 0) + 1
    into v_next_attempt
  from public.student_responses r
  where r.enrollment_id = p_enrollment_id
    and r.activity_id = p_activity_id;

  if v_next_attempt > 3 then
    raise exception 'Maximum of three attempts reached' using errcode = '22023';
  end if;

  insert into public.student_responses (
    enrollment_id, activity_id, response_text, attempt_number
  )
  values (
    p_enrollment_id, p_activity_id, p_response_text, v_next_attempt
  )
  returning * into v_response;

  return v_response;
end;
$$;

revoke all on function public.submit_student_response(uuid, uuid, text) from public;
revoke all on function public.submit_student_response(uuid, uuid, text) from anon;
grant execute on function public.submit_student_response(uuid, uuid, text) to authenticated;

-- Students must use the validated RPC rather than inserting arbitrary attempts.
revoke insert on public.student_responses from authenticated;

-- A student may only change the completion timestamp of their own preparation.
revoke update on public.student_preparations from authenticated;
grant update (completed_at) on public.student_preparations to authenticated;

-- Profile self-service is limited to non-privileged contact/display fields.
revoke update on public.profiles from authenticated;
grant update (full_name, phone, avatar_url) on public.profiles to authenticated;

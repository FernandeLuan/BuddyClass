-- One student-facing dashboard call returns only lightweight class context,
-- progress counters, unread feedback count and attendance streak.
-- Activity questions and full answer history remain behind the Activities screen.
create or replace function public.get_student_dashboard_context()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
begin
  if v_user_id is null or not coalesce((select public.is_active_student()), false) then
    return jsonb_build_object(
      'enrollments', '[]'::jsonb,
      'classes', '[]'::jsonb,
      'summary', jsonb_build_object(
        'total_activities', 0,
        'completed_activities', 0,
        'available_activities', 0,
        'pending_corrections', 0
      ),
      'attendance_streak', jsonb_build_object(
        'current_streak', 0,
        'best_streak', 0,
        'total_attended_count', 0,
        'last_attended_at', null,
        'recent_sessions', '[]'::jsonb
      ),
      'unread_feedback_count', 0
    );
  end if;

  return (
    with active_enrollments as materialized (
      select e.id, e.class_id
      from public.enrollments e
      where e.student_id = v_user_id
        and e.status = 'active'
    ),
    module_previews as materialized (
      select
        e.id as enrollment_id,
        p.class_id,
        p.module_id,
        p.activity_id,
        p.is_released
      from public.get_student_module_activity_preview() p
      join active_enrollments e on e.class_id = p.class_id
    ),
    latest_responses as materialized (
      select distinct on (r.enrollment_id, r.activity_id)
        r.id,
        r.enrollment_id,
        r.activity_id
      from public.student_responses r
      join active_enrollments e on e.id = r.enrollment_id
      order by
        r.enrollment_id,
        r.activity_id,
        r.attempt_number desc,
        r.submitted_at desc,
        r.id desc
    ),
    latest_teacher_evaluations as materialized (
      select distinct on (evaluation.response_id)
        evaluation.response_id,
        evaluation.result
      from public.evaluation_attempts evaluation
      where evaluation.evaluator = 'teacher'
        and evaluation.published_at is not null
      order by
        evaluation.response_id,
        evaluation.published_at desc,
        evaluation.created_at desc,
        evaluation.id desc
    ),
    preview_state as (
      select
        preview.*,
        activity.active as activity_active,
        latest.id as response_id,
        evaluation.result as evaluation_result
      from module_previews preview
      left join public.activities activity on activity.id = preview.activity_id
      left join latest_responses latest
        on latest.enrollment_id = preview.enrollment_id
       and latest.activity_id = preview.activity_id
      left join latest_teacher_evaluations evaluation
        on evaluation.response_id = latest.id
    ),
    class_context as (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'class_id', overview.class_id,
            'class_name', overview.class_name,
            'class_description', overview.class_description,
            'meet_url', overview.meet_url,
            'materials_title', materials.materials_title,
            'materials_url', materials.materials_url,
            'classmates', overview.classmates,
            'upcoming_sessions', overview.upcoming_sessions
          )
          order by overview.class_name
        ),
        '[]'::jsonb
      ) as value
      from public.get_student_class_overview() overview
      left join public.get_student_class_materials() materials
        on materials.class_id = overview.class_id
    ),
    summary as (
      select
        count(*)::integer as total_activities,
        count(*) filter (
          where is_released
            and coalesce(activity_active, false)
            and evaluation_result = 'correct'
        )::integer as completed_activities,
        count(*) filter (
          where is_released
            and coalesce(activity_active, false)
            and (
              response_id is null
              or evaluation_result = 'needs_revision'
            )
        )::integer as available_activities,
        count(*) filter (
          where is_released
            and coalesce(activity_active, false)
            and response_id is not null
            and evaluation_result is null
        )::integer as pending_corrections
      from preview_state
    )
    select jsonb_build_object(
      'enrollments',
      coalesce((
        select jsonb_agg(jsonb_build_object('id', id, 'class_id', class_id) order by class_id)
        from active_enrollments
      ), '[]'::jsonb),
      'classes',
      (select value from class_context),
      'individual_material_url',
      (
        select sp.post_class_material_url
        from public.student_profiles sp
        where sp.profile_id = v_user_id
      ),
      'summary',
      (
        select jsonb_build_object(
          'total_activities', total_activities,
          'completed_activities', completed_activities,
          'available_activities', available_activities,
          'pending_corrections', pending_corrections
        )
        from summary
      ),
      'attendance_streak',
      public.get_student_attendance_streak(),
      'unread_feedback_count',
      (
        select count(*)::integer
        from public.notifications notification
        where notification.recipient_id = v_user_id
          and notification.notification_type = 'activity_feedback'
          and notification.is_read = false
      )
    )
  );
end;
$$;

revoke all on function public.get_student_dashboard_context() from public, anon;
grant execute on function public.get_student_dashboard_context() to authenticated;

comment on function public.get_student_dashboard_context() is
  'Returns only student dashboard context and aggregate counters. Detailed activity prompts, submissions and item feedback are fetched on the Activities screen.';

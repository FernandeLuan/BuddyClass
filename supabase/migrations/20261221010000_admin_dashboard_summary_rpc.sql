-- Aggregate the admin dashboard in PostgreSQL instead of downloading every
-- student response and every published evaluation to the browser.
create or replace function public.get_admin_dashboard_summary(
  p_reference_at timestamptz default now()
)
returns table (
  lessons_today bigint,
  pending_corrections bigint,
  active_students bigint
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_day_start timestamptz;
  v_day_end timestamptz;
begin
  if not coalesce(public.is_admin(), false) then
    raise exception 'Only administrators can read the dashboard summary.'
      using errcode = '42501';
  end if;

  v_day_start := pg_catalog.timezone(
    'America/Sao_Paulo',
    pg_catalog.date_trunc(
      'day',
      pg_catalog.timezone('America/Sao_Paulo', p_reference_at)
    )
  );
  v_day_end := v_day_start + interval '1 day';

  return query
  select
    (
      select count(*)::bigint
      from public.class_sessions s
      where s.starts_at >= v_day_start
        and s.starts_at < v_day_end
        and s.status <> 'canceled'
    ),
    (
      select count(*)::bigint
      from public.student_responses r
      where not exists (
        select 1
        from public.evaluation_attempts e
        where e.response_id = r.id
          and e.evaluator = 'teacher'
          and e.published_at is not null
      )
    ),
    (
      select count(*)::bigint
      from public.student_profiles sp
      join public.profiles p on p.id = sp.profile_id
      where sp.account_status = 'active'
        and p.role = 'student'
    );
end;
$$;

revoke all on function public.get_admin_dashboard_summary(timestamptz) from public, anon;
grant execute on function public.get_admin_dashboard_summary(timestamptz) to authenticated;

comment on function public.get_admin_dashboard_summary(timestamptz) is
  'Returns the three admin dashboard metrics as database aggregates. Access is restricted to administrator profiles.';

-- Record individual student attendance for each completed class session
-- and expose a privacy-safe streak summary for the signed-in student.

create unique index if not exists class_sessions_id_class_id_unique
  on public.class_sessions(id, class_id);

create unique index if not exists enrollments_id_class_id_unique
  on public.enrollments(id, class_id);

create table if not exists public.class_session_attendance (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null,
  class_session_id uuid not null,
  enrollment_id uuid not null,
  status text not null check (status in ('present', 'absent', 'excused')),
  marked_by uuid not null references public.profiles(id),
  marked_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint class_session_attendance_session_same_class_fk
    foreign key (class_session_id, class_id)
    references public.class_sessions(id, class_id) on delete restrict,
  constraint class_session_attendance_enrollment_same_class_fk
    foreign key (enrollment_id, class_id)
    references public.enrollments(id, class_id) on delete restrict,
  constraint class_session_attendance_session_enrollment_key
    unique (class_session_id, enrollment_id)
);

create index if not exists class_session_attendance_enrollment_idx
  on public.class_session_attendance(enrollment_id, class_session_id);

create index if not exists class_session_attendance_class_session_idx
  on public.class_session_attendance(class_session_id, status);

create table if not exists public.class_session_attendance_audit (
  id uuid primary key default gen_random_uuid(),
  attendance_id uuid not null references public.class_session_attendance(id) on delete restrict,
  class_session_id uuid not null references public.class_sessions(id) on delete restrict,
  enrollment_id uuid not null references public.enrollments(id) on delete restrict,
  old_status text check (old_status is null or old_status in ('present', 'absent', 'excused')),
  new_status text not null check (new_status in ('present', 'absent', 'excused')),
  changed_by uuid not null references public.profiles(id),
  changed_at timestamptz not null default now()
);

create index if not exists class_session_attendance_audit_session_idx
  on public.class_session_attendance_audit(class_session_id, changed_at desc);

alter table public.class_session_attendance enable row level security;
alter table public.class_session_attendance_audit enable row level security;

drop policy if exists "class_session_attendance_student_read_own" on public.class_session_attendance;
create policy "class_session_attendance_student_read_own"
on public.class_session_attendance
for select to authenticated
using (
  (select public.is_admin())
  or exists (
    select 1
    from public.enrollments e
    where e.id = class_session_attendance.enrollment_id
      and e.student_id = (select auth.uid())
  )
);

drop policy if exists "class_session_attendance_admin_manage" on public.class_session_attendance;
create policy "class_session_attendance_admin_manage"
on public.class_session_attendance
for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

drop policy if exists "class_session_attendance_audit_admin_read" on public.class_session_attendance_audit;
create policy "class_session_attendance_audit_admin_read"
on public.class_session_attendance_audit
for select to authenticated
using ((select public.is_admin()));

drop policy if exists "class_session_attendance_audit_admin_insert" on public.class_session_attendance_audit;
create policy "class_session_attendance_audit_admin_insert"
on public.class_session_attendance_audit
for insert to authenticated
with check ((select public.is_admin()));

-- These are API-exposed tables: grant only the operations that the app needs.
grant select, insert, update on public.class_session_attendance to authenticated;
grant select, insert on public.class_session_attendance_audit to authenticated;
revoke all on public.class_session_attendance from public, anon;
revoke all on public.class_session_attendance_audit from public, anon;
revoke delete on public.class_session_attendance, public.class_session_attendance_audit from authenticated;

create or replace function public.save_class_session_attendance(
  p_class_session_id uuid,
  p_attendance jsonb
)
returns integer
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_class_id uuid;
  v_session_start_at timestamptz;
  v_session_end_at timestamptz;
  v_session_status text;
  v_expected_count integer;
  v_submitted_count integer;
  v_distinct_count integer;
  v_item record;
  v_attendance_id uuid;
  v_old_status text;
  v_saved_count integer := 0;
begin
  if (select auth.uid()) is null or not public.is_admin() then
    raise exception 'Somente o professor ou administrador pode registrar a presença.'
      using errcode = '42501';
  end if;

  if p_class_session_id is null or jsonb_typeof(p_attendance) <> 'array' then
    raise exception 'Informe a aula e a lista de presença.'
      using errcode = '22023';
  end if;

  select s.class_id, s.starts_at, s.starts_at + make_interval(mins => s.duration_minutes), s.status::text
    into v_class_id, v_session_start_at, v_session_end_at, v_session_status
  from public.class_sessions s
  where s.id = p_class_session_id;

  if not found then
    raise exception 'A aula selecionada não foi encontrada.'
      using errcode = 'P0002';
  end if;

  if v_session_status = 'canceled' then
    raise exception 'Não é possível registrar presença em uma aula cancelada.'
      using errcode = '22023';
  end if;

  if v_session_end_at > now() then
    raise exception 'A chamada só pode ser registrada depois do término da aula.'
      using errcode = '22023';
  end if;

  select count(*)::integer
    into v_expected_count
  from public.enrollments e
  where e.class_id = v_class_id
    and e.enrolled_at <= v_session_end_at
    and (e.ended_at is null or e.ended_at >= v_session_start_at);

  if v_expected_count = 0 then
    raise exception 'Esta turma não possui alunos ativos para registrar.'
      using errcode = '22023';
  end if;

  select count(*)::integer, count(distinct a.enrollment_id)::integer
    into v_submitted_count, v_distinct_count
  from jsonb_to_recordset(p_attendance) as a(enrollment_id uuid, status text);

  if v_submitted_count <> v_expected_count or v_distinct_count <> v_submitted_count then
    raise exception 'Marque a situação de todos os alunos ativos antes de salvar.'
      using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_attendance) as a(enrollment_id uuid, status text)
    left join public.enrollments e
      on e.id = a.enrollment_id
      and e.class_id = v_class_id
      and e.enrolled_at <= v_session_end_at
      and (e.ended_at is null or e.ended_at >= v_session_start_at)
    where e.id is null
      or a.status is null
      or a.status not in ('present', 'absent', 'excused')
  ) then
    raise exception 'A lista contém aluno ou situação inválida.'
      using errcode = '22023';
  end if;

  update public.class_sessions
  set status = 'completed',
      completed_at = coalesce(completed_at, now())
  where id = p_class_session_id;

  for v_item in
    select a.enrollment_id, a.status
    from jsonb_to_recordset(p_attendance) as a(enrollment_id uuid, status text)
    order by a.enrollment_id
  loop
    v_attendance_id := null;
    v_old_status := null;

    select a.id, a.status
      into v_attendance_id, v_old_status
    from public.class_session_attendance a
    where a.class_session_id = p_class_session_id
      and a.enrollment_id = v_item.enrollment_id
    for update;

    if v_attendance_id is null then
      insert into public.class_session_attendance (
        class_id, class_session_id, enrollment_id, status, marked_by
      )
      values (
        v_class_id, p_class_session_id, v_item.enrollment_id, v_item.status, (select auth.uid())
      )
      returning id into v_attendance_id;

      insert into public.class_session_attendance_audit (
        attendance_id, class_session_id, enrollment_id, old_status, new_status, changed_by
      )
      values (
        v_attendance_id, p_class_session_id, v_item.enrollment_id, null, v_item.status, (select auth.uid())
      );
      v_saved_count := v_saved_count + 1;
    elsif v_old_status is distinct from v_item.status then
      update public.class_session_attendance
      set status = v_item.status,
          marked_by = (select auth.uid()),
          marked_at = now(),
          updated_at = now()
      where id = v_attendance_id;

      insert into public.class_session_attendance_audit (
        attendance_id, class_session_id, enrollment_id, old_status, new_status, changed_by
      )
      values (
        v_attendance_id, p_class_session_id, v_item.enrollment_id, v_old_status, v_item.status, (select auth.uid())
      );
      v_saved_count := v_saved_count + 1;
    end if;
  end loop;

  return v_saved_count;
end;
$$;

revoke all on function public.save_class_session_attendance(uuid, jsonb) from public, anon;
grant execute on function public.save_class_session_attendance(uuid, jsonb) to authenticated;

create or replace function public.get_student_attendance_streak()
returns jsonb
language sql
stable
security invoker
set search_path = pg_catalog, public
as $$
  with my_attendance as materialized (
    select
      a.status,
      s.id as session_id,
      s.starts_at,
      c.name as class_name
    from public.class_session_attendance a
    join public.enrollments e on e.id = a.enrollment_id
    join public.class_sessions s on s.id = a.class_session_id
    join public.classes c on c.id = s.class_id
    where e.student_id = (select auth.uid())
      and e.status = 'active'
      and s.status = 'completed'
      and a.status in ('present', 'absent')
  ),
  ranked as (
    select
      *,
      row_number() over (order by starts_at desc, session_id desc) as recent_rank
    from my_attendance
  ),
  grouped as (
    select
      status,
      sum(case when status = 'absent' then 1 else 0 end)
        over (order by starts_at, session_id rows between unbounded preceding and current row) as streak_group
    from my_attendance
  ),
  best_streak as (
    select coalesce(max(present_count), 0)::integer as value
    from (
      select count(*) filter (where status = 'present')::integer as present_count
      from grouped
      group by streak_group
    ) streak_groups
  ),
  recent as (
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'session_id', recent_rows.session_id,
          'class_name', recent_rows.class_name,
          'starts_at', recent_rows.starts_at,
          'status', recent_rows.status
        ) order by recent_rows.starts_at desc
      ),
      '[]'::jsonb
    ) as value
    from (
      select session_id, class_name, starts_at, status
      from ranked
      order by recent_rank
      limit 6
    ) recent_rows
  ),
  current_streak as (
    select
      case
        when (select status from ranked where recent_rank = 1) <> 'present' then 0
        else (
          select count(*)::integer
          from ranked r
          where r.status = 'present'
            and r.recent_rank < coalesce(
              (select min(r2.recent_rank) from ranked r2 where r2.status = 'absent'),
              2147483647
            )
        )
      end as value
  )
  select jsonb_build_object(
    'current_streak', coalesce((select value from current_streak), 0),
    'best_streak', (select value from best_streak),
    'total_attended_count', (select count(*)::integer from my_attendance where status = 'present'),
    'last_attended_at', (select max(starts_at) from my_attendance where status = 'present'),
    'recent_sessions', (select value from recent)
  );
$$;

revoke all on function public.get_student_attendance_streak() from public, anon;
grant execute on function public.get_student_attendance_streak() to authenticated;

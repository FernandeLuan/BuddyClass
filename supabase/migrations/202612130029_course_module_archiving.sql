-- Soft-archive courses and modules without deleting learning history.
-- Existing activities, releases, student responses and evaluations remain intact.
begin;

alter table public.courses
  add column if not exists archived_at timestamptz;

create index if not exists courses_active_name_idx
  on public.courses (name)
  where archived_at is null;

drop policy if exists "courses_read_authenticated" on public.courses;
create policy "courses_read_authenticated" on public.courses
for select to authenticated
using (
  (select public.is_admin())
  or (
    (select public.is_active_student())
    and archived_at is null
  )
);

create or replace function public.archive_course(p_course_id uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_archived_at timestamptz := now();
begin
  if not coalesce((select public.is_admin()), false) then
    raise exception 'Apenas o administrador pode arquivar cursos.'
      using errcode = '42501';
  end if;

  update public.courses
  set archived_at = v_archived_at
  where id = p_course_id and archived_at is null;

  if not found then
    raise exception 'Curso não encontrado ou já arquivado.'
      using errcode = 'P0002';
  end if;

  -- Use the same timestamp so restore only reactivates modules archived
  -- as part of this course operation, not modules archived independently.
  update public.modules
  set archived_at = v_archived_at
  where course_id = p_course_id and archived_at is null;
end;
$$;

create or replace function public.restore_course(p_course_id uuid)
returns void
language plpgsql
set search_path = public
as $$
declare
  v_archived_at timestamptz;
begin
  if not coalesce((select public.is_admin()), false) then
    raise exception 'Apenas o administrador pode restaurar cursos.'
      using errcode = '42501';
  end if;

  select archived_at into v_archived_at
  from public.courses
  where id = p_course_id
  for update;

  if not found or v_archived_at is null then
    raise exception 'Curso não encontrado ou não está arquivado.'
      using errcode = 'P0002';
  end if;

  update public.modules
  set archived_at = null
  where course_id = p_course_id and archived_at = v_archived_at;

  update public.courses
  set archived_at = null
  where id = p_course_id;
end;
$$;

revoke all on function public.archive_course(uuid) from public, anon;
revoke all on function public.restore_course(uuid) from public, anon;
grant execute on function public.archive_course(uuid) to authenticated;
grant execute on function public.restore_course(uuid) to authenticated;

comment on column public.courses.archived_at is
  'When set, the course is hidden from active catalogs; learning history is preserved.';

commit;

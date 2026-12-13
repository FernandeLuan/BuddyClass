-- Safely unlink a module from one class without destroying released learning history.
-- Draft batches are disposable and are removed as part of the same transaction.
create or replace function public.unlink_class_module(
  p_class_id uuid,
  p_module_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_position integer;
begin
  if not coalesce((select public.is_admin()), false) then
    raise exception 'Apenas o administrador pode remover módulos de turmas.'
      using errcode = '42501';
  end if;

  select cm.position
    into v_position
  from public.class_modules cm
  where cm.class_id = p_class_id
    and cm.module_id = p_module_id
  for update;

  if not found then
    raise exception 'Este módulo não está vinculado a esta turma.'
      using errcode = 'P0002';
  end if;

  if exists (
    select 1
    from public.activity_release_batches b
    where b.class_id = p_class_id
      and b.module_id = p_module_id
      and b.status::text <> 'draft'
  ) then
    raise exception 'Este módulo já possui atividades liberadas. Não é possível removê-lo sem comprometer o histórico dos alunos.'
      using errcode = '23503';
  end if;

  if exists (
    select 1
    from public.student_responses sr
    join public.enrollments e on e.id = sr.enrollment_id
    join public.activities a on a.id = sr.activity_id
    where e.class_id = p_class_id
      and a.module_id = p_module_id
  ) then
    raise exception 'Existem respostas de alunos neste módulo. A remoção foi bloqueada para preservar as devolutivas e o histórico.'
      using errcode = '23503';
  end if;

  -- Draft release batches are not visible to students and may be safely discarded.
  delete from public.activity_release_batches b
  where b.class_id = p_class_id
    and b.module_id = p_module_id
    and b.status::text = 'draft';

  delete from public.class_modules cm
  where cm.class_id = p_class_id
    and cm.module_id = p_module_id;

  if not found then
    raise exception 'Não foi possível remover o vínculo do módulo.'
      using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.unlink_class_module(uuid, uuid) from public, anon;
grant execute on function public.unlink_class_module(uuid, uuid) to authenticated;

-- Make class activity delivery a single explicit action and allow safe editing before release.
begin;

create or replace function public.publish_module_activities_to_class(
  p_class_id uuid,
  p_module_id uuid,
  p_activity_ids uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_class_status text;
  v_batch_id uuid;
  v_batch_number integer;
  v_existing_draft_id uuid;
  v_existing_count integer := 0;
  v_new_count integer;
begin
  if not (select public.is_admin()) then
    raise exception 'Admin access required' using errcode='42501';
  end if;

  if p_activity_ids is null
     or cardinality(p_activity_ids) not between 1 and 4 then
    raise exception 'Selecione de uma a quatro atividades por vez.' using errcode='22023';
  end if;

  if (select count(distinct x.id) from unnest(p_activity_ids) as x(id)) <> cardinality(p_activity_ids) then
    raise exception 'A mesma atividade não pode ser selecionada duas vezes.' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_class_id::text || ':' || p_module_id::text, 0));

  select status into v_class_status
  from public.classes
  where id = p_class_id
  for update;

  if not found then
    raise exception 'Turma não encontrada.' using errcode='23503';
  end if;

  -- A turma planejada pode receber conteúdo antecipadamente. Turmas pausadas
  -- ou encerradas preservam o histórico, mas não recebem novas liberações.
  if v_class_status not in ('active', 'planned') then
    raise exception 'Ative ou planeje a turma antes de liberar novas atividades.' using errcode='22023';
  end if;

  if not exists (
    select 1 from public.modules
    where id = p_module_id and archived_at is null
  ) then
    raise exception 'Módulo não encontrado ou arquivado.' using errcode='23503';
  end if;

  if not exists (
    select 1 from public.class_modules
    where class_id = p_class_id and module_id = p_module_id
  ) then
    raise exception 'Vincule o módulo à turma antes de liberar suas atividades.' using errcode='23503';
  end if;

  select count(*) into v_new_count
  from public.activities
  where id = any(p_activity_ids) and module_id = p_module_id;

  if v_new_count <> cardinality(p_activity_ids) then
    raise exception 'Todas as atividades selecionadas precisam pertencer ao módulo escolhido.' using errcode='22023';
  end if;

  if exists (
    select 1
    from public.activity_release_batch_items bi
    join public.activity_release_batches b on b.id = bi.batch_id
    where b.class_id = p_class_id
      and b.module_id = p_module_id
      and bi.activity_id = any(p_activity_ids)
  ) then
    raise exception 'Uma ou mais atividades já foram vinculadas a esta turma.' using errcode='22023';
  end if;

  -- Reuse an existing draft created by the previous two-step interface.
  select id into v_existing_draft_id
  from public.activity_release_batches
  where class_id = p_class_id
    and module_id = p_module_id
    and status = 'draft'
  order by batch_number
  limit 1
  for update;

  if v_existing_draft_id is not null then
    select count(*) into v_existing_count
    from public.activity_release_batch_items
    where batch_id = v_existing_draft_id;

    if v_existing_count + v_new_count > 4 then
      raise exception 'Existe um lote anterior com espaço insuficiente. Libere-o antes de continuar.' using errcode='22023';
    end if;

    insert into public.activity_release_batch_items(batch_id, activity_id, position)
    select v_existing_draft_id, x.id, v_existing_count + x.ordinality::integer
    from unnest(p_activity_ids) with ordinality as x(id, ordinality);

    update public.activity_release_batches
    set status = 'released', released_at = now()
    where id = v_existing_draft_id;

    update public.activities a
    set active = true
    from public.activity_release_batch_items bi
    where bi.batch_id = v_existing_draft_id
      and bi.activity_id = a.id
      and a.module_id = p_module_id;

    return jsonb_build_object(
      'batch_id', v_existing_draft_id,
      'batch_number', (select batch_number from public.activity_release_batches where id = v_existing_draft_id),
      'activity_count', v_existing_count + v_new_count,
      'released_at', now()
    );
  end if;

  select coalesce(max(batch_number), 0) + 1 into v_batch_number
  from public.activity_release_batches
  where class_id = p_class_id;

  insert into public.activity_release_batches(class_id, module_id, batch_number, status, released_at)
  values (p_class_id, p_module_id, v_batch_number, 'released', now())
  returning id into v_batch_id;

  insert into public.activity_release_batch_items(batch_id, activity_id, position)
  select v_batch_id, x.id, x.ordinality::integer
  from unnest(p_activity_ids) with ordinality as x(id, ordinality);

  update public.activities
  set active = true
  where id = any(p_activity_ids)
    and module_id = p_module_id;

  return jsonb_build_object(
    'batch_id', v_batch_id,
    'batch_number', v_batch_number,
    'activity_count', v_new_count,
    'released_at', now()
  );
end;
$$;

revoke all on function public.publish_module_activities_to_class(uuid, uuid, uuid[]) from public, anon;
grant execute on function public.publish_module_activities_to_class(uuid, uuid, uuid[]) to authenticated;

create or replace function public.update_module_activity_with_questions(
  p_activity_id uuid,
  p_title text,
  p_instructions text,
  p_due_at timestamptz,
  p_questions jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_module_id uuid;
  v_question jsonb;
  v_item_id uuid;
  v_position integer := 0;
  v_expected_answer text;
begin
  if not (select public.is_admin()) then
    raise exception 'Admin access required' using errcode='42501';
  end if;

  if p_title is null or char_length(trim(p_title)) not between 1 and 160 then
    raise exception 'O título precisa ter entre 1 e 160 caracteres.' using errcode='22023';
  end if;

  if p_questions is null
     or jsonb_typeof(p_questions) is distinct from 'array'
     or jsonb_array_length(p_questions) not between 1 and 30 then
    raise exception 'A atividade precisa ter entre 1 e 30 questões.' using errcode='22023';
  end if;

  select module_id into v_module_id
  from public.activities
  where id = p_activity_id
  for update;

  if not found then
    raise exception 'Atividade não encontrada.' using errcode='23503';
  end if;

  if exists (
    select 1
    from public.activity_release_batch_items bi
    join public.activity_release_batches b on b.id = bi.batch_id
    where bi.activity_id = p_activity_id
      and b.status = 'released'
  ) or exists (
    select 1 from public.student_responses
    where activity_id = p_activity_id
  ) then
    raise exception 'Esta atividade já foi liberada ou respondida. Para preservar o histórico, não é possível editar seu conteúdo.' using errcode='22023';
  end if;

  update public.activities
  set title = trim(p_title),
      instructions = coalesce(nullif(trim(p_instructions), ''), 'Responda aos itens abaixo.'),
      due_at = p_due_at
  where id = p_activity_id;

  delete from public.activity_item_keys k
  using public.activity_items i
  where k.activity_item_id = i.id
    and i.activity_id = p_activity_id;

  delete from public.activity_items
  where activity_id = p_activity_id;

  for v_question in select value from jsonb_array_elements(p_questions)
  loop
    v_position := v_position + 1;

    if char_length(trim(coalesce(v_question->>'prompt', ''))) not between 1 and 2000 then
      raise exception 'Cada questão precisa ter um enunciado de 1 a 2000 caracteres.' using errcode='22023';
    end if;

    v_expected_answer := nullif(trim(coalesce(v_question->>'expected_answer', '')), '');
    if v_expected_answer is not null and char_length(v_expected_answer) > 4000 then
      raise exception 'A resposta de referência ultrapassou 4000 caracteres.' using errcode='22023';
    end if;

    insert into public.activity_items(activity_id, prompt, position)
    values (p_activity_id, trim(v_question->>'prompt'), v_position)
    returning id into v_item_id;

    if v_expected_answer is not null then
      insert into public.activity_item_keys(activity_item_id, expected_answer, notes, alternate_answers)
      values (
        v_item_id,
        v_expected_answer,
        nullif(trim(v_question->>'notes'), ''),
        case when jsonb_typeof(v_question->'alternate_answers') = 'array'
          then v_question->'alternate_answers' else '[]'::jsonb end
      );
    end if;
  end loop;
end;
$$;

revoke all on function public.update_module_activity_with_questions(uuid, text, text, timestamptz, jsonb) from public, anon;
grant execute on function public.update_module_activity_with_questions(uuid, text, text, timestamptz, jsonb) to authenticated;

commit;

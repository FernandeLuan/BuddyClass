-- Restore strict response validation and serialize edits against per-class releases.

begin;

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
  v_answer_type text;
  v_answer_options jsonb;
  v_left_item text;
  v_expected_map jsonb;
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

  -- Lock the activity row so a release cannot race with a stale open editor.
  select module_id into v_module_id
  from public.activities
  where id=p_activity_id
  for update;

  if not found then
    raise exception 'Atividade não encontrada.' using errcode='23503';
  end if;

  if exists (
    select 1 from public.activity_releases
    where activity_id=p_activity_id
  ) or exists (
    select 1
    from public.activity_release_batch_items bi
    join public.activity_release_batches b on b.id=bi.batch_id
    where bi.activity_id=p_activity_id and b.status='released'
  ) or exists (
    select 1 from public.student_responses where activity_id=p_activity_id
  ) then
    raise exception 'Esta atividade já foi liberada ou respondida. Para preservar o histórico, não é possível editar seu conteúdo.' using errcode='22023';
  end if;

  update public.activities
  set title=trim(p_title),
      instructions=coalesce(nullif(trim(p_instructions),''),'Responda aos itens abaixo.'),
      due_at=p_due_at
  where id=p_activity_id;

  delete from public.activity_item_keys k
  using public.activity_items i
  where k.activity_item_id=i.id and i.activity_id=p_activity_id;

  delete from public.activity_items where activity_id=p_activity_id;

  for v_question in select value from jsonb_array_elements(p_questions)
  loop
    v_position:=v_position+1;

    if char_length(trim(coalesce(v_question->>'prompt',''))) not between 1 and 2000 then
      raise exception 'Cada questão precisa ter um enunciado de 1 a 2000 caracteres.' using errcode='22023';
    end if;
    if char_length(coalesce(v_question->>'context',''))>500 then
      raise exception 'A orientação curta precisa ter no máximo 500 caracteres.' using errcode='22023';
    end if;

    v_answer_type:=coalesce(nullif(v_question->>'answer_type',''),'written');
    if v_answer_type not in ('written','fill_blank','multiple_choice','matching') then
      raise exception 'Formato de resposta não reconhecido.' using errcode='22023';
    end if;

    v_answer_options:=coalesce(v_question->'answer_options','{}'::jsonb);
    if jsonb_typeof(v_answer_options) is distinct from 'object' then
      raise exception 'As opções da questão precisam estar em formato válido.' using errcode='22023';
    end if;

    v_expected_answer:=nullif(trim(coalesce(v_question->>'expected_answer','')),'');
    if v_expected_answer is not null and char_length(v_expected_answer)>4000 then
      raise exception 'A resposta de referência ultrapassou 4000 caracteres.' using errcode='22023';
    end if;

    if v_answer_type='multiple_choice' then
      if jsonb_typeof(v_answer_options->'choices') is distinct from 'array'
         or jsonb_array_length(coalesce(v_answer_options->'choices','[]'::jsonb)) not between 2 and 10 then
        raise exception 'A múltipla escolha precisa ter de duas a dez alternativas.' using errcode='22023';
      end if;
      if v_expected_answer is null or not exists(
        select 1 from jsonb_array_elements_text(v_answer_options->'choices') as options(value)
        where options.value=v_expected_answer
      ) then
        raise exception 'Selecione uma das alternativas como resposta de referência.' using errcode='22023';
      end if;
    elsif v_answer_type='matching' then
      if jsonb_typeof(v_answer_options->'left_items') is distinct from 'array'
         or jsonb_array_length(coalesce(v_answer_options->'left_items','[]'::jsonb)) not between 1 and 12
         or jsonb_typeof(v_answer_options->'right_items') is distinct from 'array'
         or jsonb_array_length(coalesce(v_answer_options->'right_items','[]'::jsonb)) not between 2 and 12 then
        raise exception 'A associação precisa de itens na primeira coluna e pelo menos duas opções na segunda.' using errcode='22023';
      end if;
      begin
        v_expected_map:=v_expected_answer::jsonb;
      exception when others then
        raise exception 'Informe a associação correta de todos os itens.' using errcode='22023';
      end;
      if jsonb_typeof(v_expected_map) is distinct from 'object' then
        raise exception 'O gabarito da associação precisa estar completo.' using errcode='22023';
      end if;
      for v_left_item in select jsonb_array_elements_text(v_answer_options->'left_items')
      loop
        if not exists(
          select 1 from jsonb_array_elements_text(v_answer_options->'right_items') as options(value)
          where options.value=v_expected_map->>v_left_item
        ) then
          raise exception 'Complete o gabarito de associação de todos os itens.' using errcode='22023';
        end if;
      end loop;
    end if;

    insert into public.activity_items(
      activity_id,prompt,context,position,answer_type,answer_options
    )
    values(
      p_activity_id,
      trim(v_question->>'prompt'),
      nullif(trim(coalesce(v_question->>'context','')),''),
      v_position,
      v_answer_type,
      v_answer_options
    )
    returning id into v_item_id;

    if v_expected_answer is not null then
      insert into public.activity_item_keys(
        activity_item_id,expected_answer,notes,alternate_answers
      )
      values(
        v_item_id,
        v_expected_answer,
        nullif(trim(coalesce(v_question->>'notes','')),''),
        case when jsonb_typeof(v_question->'alternate_answers')='array'
          then v_question->'alternate_answers' else '[]'::jsonb end
      );
    end if;
  end loop;
end;
$$;

revoke all on function public.update_module_activity_with_questions(uuid,text,text,timestamptz,jsonb) from public,anon;
grant execute on function public.update_module_activity_with_questions(uuid,text,text,timestamptz,jsonb) to authenticated;

-- Acquire the same activity-row lock before publishing so edit and release
-- operations serialize. If publishing wins, a stale editor sees the release
-- and refuses to overwrite content students may already have opened.
create or replace function public.release_activities_to_class(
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
  v_requested_count integer;
  v_valid_count integer;
  v_released_count integer;
  v_released_at timestamptz := now();
begin
  if not (select public.is_admin()) then
    raise exception 'Admin access required' using errcode='42501';
  end if;

  if p_activity_ids is null or cardinality(p_activity_ids)<1 or cardinality(p_activity_ids)>100 then
    raise exception 'Select between one and 100 activities' using errcode='22023';
  end if;

  select count(distinct activity_id)::integer
  into v_requested_count
  from unnest(p_activity_ids) as requested(activity_id);

  if v_requested_count<>cardinality(p_activity_ids) then
    raise exception 'The selected activity list contains duplicates' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_class_id::text||':'||p_module_id::text,0));

  if not exists (
    select 1 from public.classes
    where id=p_class_id and status in ('active','planned')
  ) then
    raise exception 'This class cannot receive new activities' using errcode='22023';
  end if;

  if not exists (
    select 1 from public.modules
    where id=p_module_id and archived_at is null
  ) then
    raise exception 'Restore the module before releasing activities' using errcode='22023';
  end if;

  if not exists (
    select 1 from public.class_modules
    where class_id=p_class_id and module_id=p_module_id
  ) then
    raise exception 'The module is not assigned to this class' using errcode='23503';
  end if;

  perform a.id
  from public.activities a
  where a.id=any(p_activity_ids)
  order by a.id
  for update;

  select count(*)::integer
  into v_valid_count
  from public.activities
  where id=any(p_activity_ids) and module_id=p_module_id;

  if v_valid_count<>v_requested_count then
    raise exception 'Every selected activity must belong to the selected module' using errcode='22023';
  end if;

  insert into public.activity_releases(class_id,module_id,activity_id,released_by,released_at)
  select p_class_id,p_module_id,a.id,(select auth.uid()),v_released_at
  from public.activities a
  where a.id=any(p_activity_ids) and a.module_id=p_module_id
  on conflict(class_id,activity_id) do nothing;

  get diagnostics v_released_count = row_count;

  update public.activities
  set active=true
  where id=any(p_activity_ids) and module_id=p_module_id;

  return jsonb_build_object(
    'class_id',p_class_id,
    'module_id',p_module_id,
    'released_count',v_released_count,
    'selected_count',v_requested_count,
    'released_at',v_released_at
  );
end;
$$;

revoke all on function public.release_activities_to_class(uuid,uuid,uuid[]) from public,anon;
grant execute on function public.release_activities_to_class(uuid,uuid,uuid[]) to authenticated;

create or replace function public.release_activity_batch(p_batch_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_batch public.activity_release_batches;
  v_activity_count integer;
  v_released_at timestamptz := now();
begin
  if not (select public.is_admin()) then
    raise exception 'Admin access required' using errcode='42501';
  end if;

  select * into v_batch
  from public.activity_release_batches
  where id=p_batch_id
  for update;

  if not found then
    raise exception 'Activity batch not found' using errcode='P0002';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_batch.class_id::text,0));

  if v_batch.status='released' then
    raise exception 'This activity batch has already been released' using errcode='22023';
  end if;

  if exists (
    select 1 from public.activity_release_batches earlier
    where earlier.class_id=v_batch.class_id
      and earlier.module_id=v_batch.module_id
      and earlier.status='draft'
      and earlier.batch_number<v_batch.batch_number
  ) then
    raise exception 'Release the earlier activity batch first' using errcode='22023';
  end if;

  perform a.id
  from public.activities a
  join public.activity_release_batch_items bi on bi.activity_id=a.id
  where bi.batch_id=v_batch.id
  order by a.id
  for update;

  select count(*)::integer into v_activity_count
  from public.activity_release_batch_items bi
  join public.activities a on a.id=bi.activity_id
  where bi.batch_id=v_batch.id and a.module_id=v_batch.module_id;

  if v_activity_count<1 or v_activity_count>4 then
    raise exception 'A legacy batch must contain between one and four activities' using errcode='22023';
  end if;

  insert into public.activity_releases(class_id,module_id,activity_id,released_by,released_at)
  select v_batch.class_id,v_batch.module_id,bi.activity_id,(select auth.uid()),v_released_at
  from public.activity_release_batch_items bi
  join public.activities a on a.id=bi.activity_id and a.module_id=v_batch.module_id
  where bi.batch_id=v_batch.id
  on conflict(class_id,activity_id) do nothing;

  update public.activity_release_batches
  set status='released',released_at=v_released_at
  where id=v_batch.id;

  update public.activities a set active=true
  from public.activity_release_batch_items bi
  where bi.batch_id=v_batch.id and bi.activity_id=a.id and a.module_id=v_batch.module_id;

  return jsonb_build_object(
    'batch_id',v_batch.id,
    'batch_number',v_batch.batch_number,
    'activity_count',v_activity_count,
    'released_at',v_released_at
  );
end;
$$;

revoke all on function public.release_activity_batch(uuid) from public,anon;
grant execute on function public.release_activity_batch(uuid) to authenticated;

-- Preserve strict question-ID, JSON-value and retry validation while checking
-- the new class/activity release relationship.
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
  v_response_json jsonb;
  v_expected_item_ids uuid[];
  v_previous_evaluation_id uuid;
  v_item_feedback_count integer := 0;
  v_expected_count integer := 0;
  v_received_count integer := 0;
  v_key text;
  v_value jsonb;
  v_item_answer_type text;
  v_item_answer_options jsonb;
  v_match_key text;
  v_match_value jsonb;
  v_left_item_count integer;
  v_match_count integer;
begin
  if v_student_id is null then
    raise exception 'Authentication required' using errcode='28000';
  end if;

  if p_response_text is null or char_length(p_response_text) < 1 or char_length(p_response_text) > 12000 then
    raise exception 'Response text must contain between 1 and 12000 characters' using errcode='22023';
  end if;

  begin
    v_response_json := p_response_text::jsonb;
  exception when others then
    raise exception 'Responses must be sent as a JSON object keyed by question id' using errcode='22023';
  end;

  if jsonb_typeof(v_response_json) is distinct from 'object' then
    raise exception 'Responses must be sent as a JSON object keyed by question id' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_enrollment_id::text||':'||p_activity_id::text,0));

  if not exists (
    select 1
    from public.enrollments e
    join public.activities a on a.id=p_activity_id and a.active=true
    join public.class_modules cm on cm.class_id=e.class_id and cm.module_id=a.module_id
    join public.activity_releases r
      on r.class_id=e.class_id and r.module_id=a.module_id and r.activity_id=a.id
    where e.id=p_enrollment_id
      and e.student_id=v_student_id
      and e.status='active'
      and (select public.is_active_student())
  ) then
    raise exception 'Activity is not available for this active enrollment' using errcode='42501';
  end if;

  select coalesce(max(r.attempt_number),0)+1 into v_next_attempt
  from public.student_responses r
  where r.enrollment_id=p_enrollment_id and r.activity_id=p_activity_id;

  if v_next_attempt > 3 then
    raise exception 'Maximum of three attempts reached' using errcode='22023';
  end if;

  if v_next_attempt = 1 then
    select coalesce(array_agg(i.id order by i.position),'{}'::uuid[])
      into v_expected_item_ids
    from public.activity_items i
    where i.activity_id=p_activity_id;
  else
    select ea.id into v_previous_evaluation_id
    from public.student_responses previous
    join public.evaluation_attempts ea on ea.response_id=previous.id
    where previous.enrollment_id=p_enrollment_id
      and previous.activity_id=p_activity_id
      and previous.attempt_number=v_next_attempt-1
      and ea.evaluator='teacher'
      and ea.published_at is not null
    order by ea.published_at desc
    limit 1;

    if v_previous_evaluation_id is null then
      raise exception 'The previous attempt must be evaluated by the teacher before retrying' using errcode='42501';
    end if;

    select count(*)::integer into v_item_feedback_count
    from public.activity_evaluation_item_feedback
    where evaluation_attempt_id=v_previous_evaluation_id;

    if v_item_feedback_count = 0 then
      -- Compatibility for corrections published before question-level feedback existed.
      select coalesce(array_agg(i.id order by i.position),'{}'::uuid[])
        into v_expected_item_ids
      from public.activity_items i
      where i.activity_id=p_activity_id;
    else
      select coalesce(array_agg(f.activity_item_id order by i.position),'{}'::uuid[])
        into v_expected_item_ids
      from public.activity_evaluation_item_feedback f
      join public.activity_items i on i.id=f.activity_item_id
      where f.evaluation_attempt_id=v_previous_evaluation_id
        and f.result='needs_revision';
    end if;
  end if;

  v_expected_count := cardinality(v_expected_item_ids);
  if v_expected_count < 1 then
    raise exception 'No questions require another attempt' using errcode='22023';
  end if;

  select count(*)::integer into v_received_count
  from jsonb_object_keys(v_response_json);

  if v_received_count <> v_expected_count then
    raise exception 'Submit only the questions currently assigned for your attempt' using errcode='22023';
  end if;

  for v_key, v_value in select key, value from jsonb_each(v_response_json)
  loop
    if not exists (
      select 1 from unnest(v_expected_item_ids) as expected(item_id)
      where expected.item_id::text = v_key
    ) then
      raise exception 'A submitted question is not part of the current attempt' using errcode='22023';
    end if;

    select coalesce(i.answer_type,'written'),coalesce(i.answer_options,'{}'::jsonb)
      into v_item_answer_type,v_item_answer_options
    from public.activity_items i
    where i.id=v_key::uuid and i.activity_id=p_activity_id;

    if not found then
      raise exception 'A submitted question is not part of the current activity' using errcode='22023';
    end if;

    if v_item_answer_type in ('written','fill_blank') then
      if jsonb_typeof(v_value) is distinct from 'string' then
        raise exception 'Text answers must be strings' using errcode='22023';
      end if;
      if char_length(trim(v_value#>>'{}'))=0 then
        raise exception 'Every submitted answer must contain a value' using errcode='22023';
      end if;
    elsif v_item_answer_type='multiple_choice' then
      if jsonb_typeof(v_value) is distinct from 'string' then
        raise exception 'Multiple-choice answers must be a selected choice' using errcode='22023';
      end if;
      if not exists (
        select 1
        from jsonb_array_elements_text(coalesce(v_item_answer_options->'choices','[]'::jsonb)) as choice(value)
        where choice.value=v_value#>>'{}'
      ) then
        raise exception 'A submitted choice is not available for this question' using errcode='22023';
      end if;
    elsif v_item_answer_type='matching' then
      if jsonb_typeof(v_value) is distinct from 'object' then
        raise exception 'Matching answers must be an object keyed by left item' using errcode='22023';
      end if;

      select count(*)::integer into v_left_item_count
      from jsonb_array_elements_text(coalesce(v_item_answer_options->'left_items','[]'::jsonb));

      select count(*)::integer into v_match_count
      from jsonb_object_keys(v_value);

      if v_match_count<>v_left_item_count then
        raise exception 'Submit one matching choice for every item' using errcode='22023';
      end if;

      for v_match_key,v_match_value in select key,value from jsonb_each(v_value)
      loop
        if not exists (
          select 1
          from jsonb_array_elements_text(coalesce(v_item_answer_options->'left_items','[]'::jsonb)) as left_item(value)
          where left_item.value=v_match_key
        ) then
          raise exception 'A matching answer contains an unknown item' using errcode='22023';
        end if;

        if jsonb_typeof(v_match_value) is distinct from 'string'
           or char_length(trim(v_match_value#>>'{}'))=0 then
          raise exception 'Every matching answer must contain a selected value' using errcode='22023';
        end if;

        if not exists (
          select 1
          from jsonb_array_elements_text(coalesce(v_item_answer_options->'right_items','[]'::jsonb)) as right_item(value)
          where right_item.value=v_match_value#>>'{}'
        ) then
          raise exception 'A matching answer contains an unavailable choice' using errcode='22023';
        end if;
      end loop;
    else
      raise exception 'Unsupported question answer type' using errcode='22023';
    end if;
  end loop;

  insert into public.student_responses(enrollment_id,activity_id,response_text,attempt_number)
  values(p_enrollment_id,p_activity_id,p_response_text,v_next_attempt)
  returning * into v_response;

  return v_response;
end;
$$;

revoke all on function public.submit_student_response(uuid,uuid,text) from public,anon;
grant execute on function public.submit_student_response(uuid,uuid,text) to authenticated;

commit;

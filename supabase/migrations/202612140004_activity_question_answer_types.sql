-- Support an individual answer interaction for each authored activity question.
begin;

alter table public.activity_items
  add column if not exists answer_type text not null default 'written',
  add column if not exists answer_options jsonb not null default '{}'::jsonb;

alter table public.activity_items
  drop constraint if exists activity_items_answer_type_check,
  add constraint activity_items_answer_type_check
    check (answer_type in ('written','fill_blank','multiple_choice','matching')),
  drop constraint if exists activity_items_answer_options_check,
  add constraint activity_items_answer_options_check
    check (jsonb_typeof(answer_options) = 'object');

create or replace function public.create_module_activity_with_questions(
  p_module_id uuid,
  p_title text,
  p_instructions text,
  p_due_at timestamptz,
  p_questions jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_activity_id uuid;
  v_item_id uuid;
  v_question jsonb;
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

  if not exists(select 1 from public.modules where id=p_module_id and archived_at is null) then
    raise exception 'Active module not found' using errcode='23503';
  end if;

  if p_title is null or char_length(trim(p_title)) not between 1 and 160 then
    raise exception 'Activity title must contain 1 to 160 characters' using errcode='22023';
  end if;

  if p_questions is null
     or jsonb_typeof(p_questions) is distinct from 'array'
     or jsonb_array_length(p_questions) not between 1 and 30 then
    raise exception 'Provide between 1 and 30 questions' using errcode='22023';
  end if;

  insert into public.activities(
    module_id,title,instructions,position,active,due_at
  )
  values (
    p_module_id,trim(p_title),
    coalesce(nullif(trim(p_instructions),''),'Responda aos itens abaixo.'),
    coalesce((select max(position)+1 from public.activities where module_id=p_module_id),1),
    false,p_due_at
  )
  returning id into v_activity_id;

  for v_question in select value from jsonb_array_elements(p_questions)
  loop
    v_position:=v_position+1;

    if char_length(trim(coalesce(v_question->>'prompt',''))) not between 1 and 2000 then
      raise exception 'Every question must contain 1 to 2000 characters' using errcode='22023';
    end if;

    if char_length(coalesce(v_question->>'context',''))>500 then
      raise exception 'Question guidance must contain at most 500 characters' using errcode='22023';
    end if;

    v_answer_type:=coalesce(nullif(v_question->>'answer_type',''),'written');
    if v_answer_type not in ('written','fill_blank','multiple_choice','matching') then
      raise exception 'Unsupported question answer type' using errcode='22023';
    end if;

    v_answer_options:=coalesce(v_question->'answer_options','{}'::jsonb);
    if jsonb_typeof(v_answer_options) is distinct from 'object' then
      raise exception 'Question answer options must be an object' using errcode='22023';
    end if;

    v_expected_answer:=nullif(trim(coalesce(v_question->>'expected_answer','')),'');
    if v_expected_answer is not null and char_length(v_expected_answer)>4000 then
      raise exception 'Reference answers must contain at most 4000 characters' using errcode='22023';
    end if;

    if v_answer_type='multiple_choice' then
      if jsonb_typeof(v_answer_options->'choices') is distinct from 'array'
         or jsonb_array_length(coalesce(v_answer_options->'choices','[]'::jsonb)) not between 2 and 10 then
        raise exception 'Multiple choice questions need between two and ten options' using errcode='22023';
      end if;
      if v_expected_answer is null or not exists(
        select 1 from jsonb_array_elements_text(v_answer_options->'choices') as options(value)
        where options.value=v_expected_answer
      ) then
        raise exception 'Select one of the multiple choice options as the reference answer' using errcode='22023';
      end if;
    elsif v_answer_type='matching' then
      if jsonb_typeof(v_answer_options->'left_items') is distinct from 'array'
         or jsonb_array_length(coalesce(v_answer_options->'left_items','[]'::jsonb)) not between 1 and 12
         or jsonb_typeof(v_answer_options->'right_items') is distinct from 'array'
         or jsonb_array_length(coalesce(v_answer_options->'right_items','[]'::jsonb)) not between 2 and 12 then
        raise exception 'Matching questions need items in the first column and at least two options in the second column' using errcode='22023';
      end if;
      begin
        v_expected_map:=v_expected_answer::jsonb;
      exception when others then
        raise exception 'Provide the correct match for every item' using errcode='22023';
      end;
      if jsonb_typeof(v_expected_map) is distinct from 'object' then
        raise exception 'Matching reference answers must be an object' using errcode='22023';
      end if;
      for v_left_item in select jsonb_array_elements_text(v_answer_options->'left_items')
      loop
        if not exists(
          select 1 from jsonb_array_elements_text(v_answer_options->'right_items') as options(value)
          where options.value=v_expected_map->>v_left_item
        ) then
          raise exception 'Complete the reference match for every item in the first column' using errcode='22023';
        end if;
      end loop;
    end if;

    insert into public.activity_items(
      activity_id,prompt,context,position,answer_type,answer_options
    )
    values(
      v_activity_id,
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

  return v_activity_id;
end;
$$;

revoke all on function public.create_module_activity_with_questions(uuid,text,text,timestamptz,jsonb) from public,anon;
grant execute on function public.create_module_activity_with_questions(uuid,text,text,timestamptz,jsonb) to authenticated;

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

  select module_id into v_module_id
  from public.activities
  where id=p_activity_id
  for update;

  if not found then
    raise exception 'Atividade não encontrada.' using errcode='23503';
  end if;

  if exists (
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

commit;

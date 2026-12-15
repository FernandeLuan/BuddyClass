-- Allow newly appended activity questions on a subsequent attempt while
-- keeping questions already marked correct locked to their previous answers.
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
  v_previous_response_id uuid;
  v_previous_response_text text;
  v_previous_response_json jsonb := '{}'::jsonb;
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
    select previous.id, previous.response_text, ea.id
      into v_previous_response_id, v_previous_response_text, v_previous_evaluation_id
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

    -- Preserve the prior answer map so questions appended after the previous
    -- attempt can be assigned without reopening items already marked correct.
    begin
      v_previous_response_json := v_previous_response_text::jsonb;
      if jsonb_typeof(v_previous_response_json) is distinct from 'object' then
        v_previous_response_json := '{}'::jsonb;
      end if;
    exception when others then
      v_previous_response_json := '{}'::jsonb;
    end;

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
      select coalesce(array_agg(i.id order by i.position),'{}'::uuid[])
        into v_expected_item_ids
      from public.activity_items i
      where i.activity_id=p_activity_id
        and (
          exists (
            select 1
            from public.activity_evaluation_item_feedback f
            where f.evaluation_attempt_id=v_previous_evaluation_id
              and f.activity_item_id=i.id
              and f.result='needs_revision'
          )
          or not (v_previous_response_json ? i.id::text)
        );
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

-- Add question-level teacher feedback, selective retries and end-to-end activity notifications.
begin;

create table if not exists public.activity_evaluation_item_feedback (
  id uuid primary key default gen_random_uuid(),
  evaluation_attempt_id uuid not null references public.evaluation_attempts(id) on delete cascade,
  activity_item_id uuid not null references public.activity_items(id) on delete cascade,
  result text not null check (result in ('correct','needs_revision')),
  feedback text not null default '' check (char_length(feedback) <= 2000),
  created_at timestamptz not null default now(),
  unique (evaluation_attempt_id, activity_item_id)
);

create index if not exists activity_evaluation_item_feedback_item_idx
  on public.activity_evaluation_item_feedback(activity_item_id, evaluation_attempt_id);

alter table public.activity_evaluation_item_feedback enable row level security;

drop policy if exists "activity_evaluation_item_feedback_read_own" on public.activity_evaluation_item_feedback;
create policy "activity_evaluation_item_feedback_read_own"
on public.activity_evaluation_item_feedback
for select to authenticated
using (
  (select public.is_admin())
  or exists (
    select 1
    from public.evaluation_attempts ea
    join public.student_responses sr on sr.id = ea.response_id
    join public.enrollments e on e.id = sr.enrollment_id
    where ea.id = activity_evaluation_item_feedback.evaluation_attempt_id
      and e.student_id = (select auth.uid())
      and e.status = 'active'
  )
);

grant select on public.activity_evaluation_item_feedback to authenticated;
revoke insert, update, delete on public.activity_evaluation_item_feedback from anon, authenticated;

-- Publish one teacher evaluation with a result/comment for every item.
-- The existing evaluation trigger sends the student notification after this insert.
create or replace function public.publish_teacher_evaluation(
  p_response_id uuid,
  p_feedback text,
  p_item_feedback jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_activity_id uuid;
  v_evaluation_id uuid;
  v_expected_count integer;
  v_received_count integer;
  v_has_revision boolean;
  v_item jsonb;
  v_item_id uuid;
  v_result text;
  v_comment text;
begin
  if not (select public.is_admin()) then
    raise exception 'Admin access required' using errcode='42501';
  end if;

  perform 1
  from public.student_responses
  where id = p_response_id
  for update;

  if not found then
    raise exception 'Student response not found' using errcode='23503';
  end if;

  select activity_id into v_activity_id
  from public.student_responses
  where id = p_response_id;

  if exists (
    select 1 from public.evaluation_attempts
    where response_id = p_response_id
      and evaluator = 'teacher'
      and published_at is not null
  ) then
    raise exception 'This response already has a published teacher evaluation' using errcode='23505';
  end if;

  if p_item_feedback is null
     or jsonb_typeof(p_item_feedback) is distinct from 'array'
     or jsonb_array_length(p_item_feedback) not between 1 and 30 then
    raise exception 'Provide a result for every question' using errcode='22023';
  end if;

  select count(*)::integer into v_expected_count
  from public.activity_items
  where activity_id = v_activity_id;

  v_received_count := jsonb_array_length(p_item_feedback);
  if v_expected_count < 1 or v_received_count <> v_expected_count then
    raise exception 'Every activity question must receive exactly one result' using errcode='22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_item_feedback) as entry(value)
    where coalesce(entry.value->>'result','') not in ('correct','needs_revision')
       or coalesce(entry.value->>'activity_item_id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or char_length(coalesce(entry.value->>'feedback','')) > 2000
  ) then
    raise exception 'Each question needs a valid result and a comment of at most 2000 characters' using errcode='22023';
  end if;

  if exists (
    select 1
    from (
      select (entry.value->>'activity_item_id')::uuid as item_id, count(*) as item_count
      from jsonb_array_elements(p_item_feedback) as entry(value)
      group by (entry.value->>'activity_item_id')::uuid
      having count(*) > 1
    ) duplicates
  ) then
    raise exception 'A question cannot receive more than one result' using errcode='22023';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_item_feedback) as entry(value)
    where not exists (
      select 1 from public.activity_items i
      where i.id = (entry.value->>'activity_item_id')::uuid
        and i.activity_id = v_activity_id
    )
  ) then
    raise exception 'A feedback item does not belong to this activity' using errcode='22023';
  end if;

  if exists (
    select 1
    from public.activity_items i
    where i.activity_id = v_activity_id
      and not exists (
        select 1
        from jsonb_array_elements(p_item_feedback) as entry(value)
        where (entry.value->>'activity_item_id')::uuid = i.id
      )
  ) then
    raise exception 'A result is missing for one or more questions' using errcode='22023';
  end if;

  select exists (
    select 1
    from jsonb_array_elements(p_item_feedback) as entry(value)
    where entry.value->>'result' = 'needs_revision'
  ) into v_has_revision;

  insert into public.evaluation_attempts (
    response_id, result, feedback, evaluator, created_by, published_at
  )
  values (
    p_response_id,
    case when v_has_revision then 'review' else 'correct' end,
    coalesce(nullif(trim(p_feedback),''),'Correção registrada por questão.'),
    'teacher',
    (select auth.uid()),
    now()
  )
  returning id into v_evaluation_id;

  for v_item in select value from jsonb_array_elements(p_item_feedback)
  loop
    v_item_id := (v_item->>'activity_item_id')::uuid;
    v_result := v_item->>'result';
    v_comment := coalesce(nullif(trim(v_item->>'feedback'),''),'');

    insert into public.activity_evaluation_item_feedback (
      evaluation_attempt_id, activity_item_id, result, feedback
    )
    values (v_evaluation_id, v_item_id, v_result, v_comment);
  end loop;

  return v_evaluation_id;
end;
$$;

revoke all on function public.publish_teacher_evaluation(uuid,text,jsonb) from public, anon;
grant execute on function public.publish_teacher_evaluation(uuid,text,jsonb) to authenticated;

-- Retry submissions must contain only the questions the teacher marked for review.
-- Legacy evaluations without item feedback remain compatible and still require all items.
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
    join public.activity_release_batch_items bi on bi.activity_id=a.id
    join public.activity_release_batches b on b.id=bi.batch_id
      and b.class_id=e.class_id and b.module_id=a.module_id and b.status='released'
    where e.id=p_enrollment_id and e.student_id=v_student_id and e.status='active'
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

    if jsonb_typeof(v_value) = 'string' then
      if char_length(trim(v_value#>>'{}')) = 0 then
        raise exception 'Every submitted answer must contain a value' using errcode='22023';
      end if;
    elsif jsonb_typeof(v_value) = 'object' then
      if not exists (select 1 from jsonb_each(v_value))
         or exists (
           select 1 from jsonb_each(v_value) pair
           where jsonb_typeof(pair.value) <> 'string'
              or char_length(trim(pair.value#>>'{}')) = 0
         ) then
        raise exception 'Every matching answer must contain a selected value' using errcode='22023';
      end if;
    else
      raise exception 'Unsupported answer value' using errcode='22023';
    end if;
  end loop;

  insert into public.student_responses(enrollment_id,activity_id,response_text,attempt_number)
  values(p_enrollment_id,p_activity_id,p_response_text,v_next_attempt)
  returning * into v_response;

  return v_response;
end;
$$;

revoke all on function public.submit_student_response(uuid,uuid,text) from public, anon;
grant execute on function public.submit_student_response(uuid,uuid,text) to authenticated;

-- Notify enrolled students when an activity becomes available to their class.
create or replace function public.notify_students_for_released_activity(
  p_batch_id uuid,
  p_activity_id uuid
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_class_id uuid;
begin
  select b.class_id, a.title
    into v_class_id, v_title
  from public.activity_release_batches b
  join public.activity_release_batch_items bi on bi.batch_id=b.id
    and bi.activity_id=p_activity_id
  join public.activities a on a.id=bi.activity_id
    and a.module_id=b.module_id
  where b.id=p_batch_id
    and b.status='released';

  if v_class_id is null then
    return;
  end if;

  insert into public.notifications (
    recipient_id,title,body,notification_type,related_entity_type,related_entity_id
  )
  select e.student_id,
         'Nova atividade disponível',
         'A atividade "'||coalesce(v_title,'Atividade')||'" já está disponível na área de atividades.',
         'activity_released',
         'activity',
         p_activity_id
  from public.enrollments e
  where e.class_id=v_class_id
    and e.status='active'
  on conflict (recipient_id,related_entity_type,related_entity_id)
    where related_entity_id is not null
  do nothing;
end;
$$;

create or replace function public.notify_students_after_activity_release_batch_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item record;
begin
  if new.status <> 'released' then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.status = 'released' then
      return new;
    end if;
  end if;

  for v_item in
    select bi.activity_id
    from public.activity_release_batch_items bi
    where bi.batch_id=new.id
  loop
    perform public.notify_students_for_released_activity(new.id,v_item.activity_id);
  end loop;

  return new;
end;
$$;

create or replace function public.notify_students_after_released_activity_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.notify_students_for_released_activity(new.batch_id,new.activity_id);
  return new;
end;
$$;

drop trigger if exists activity_release_batch_notifications on public.activity_release_batches;
create trigger activity_release_batch_notifications
after insert or update of status on public.activity_release_batches
for each row execute function public.notify_students_after_activity_release_batch_change();

drop trigger if exists activity_release_item_notifications on public.activity_release_batch_items;
create trigger activity_release_item_notifications
after insert on public.activity_release_batch_items
for each row execute function public.notify_students_after_released_activity_insert();

-- Notify every administrator when a student submits a new attempt.
create or replace function public.notify_admins_after_student_response()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student_name text;
  v_activity_title text;
begin
  select p.full_name, a.title
    into v_student_name, v_activity_title
  from public.enrollments e
  join public.profiles p on p.id=e.student_id
  join public.activities a on a.id=new.activity_id
  where e.id=new.enrollment_id;

  insert into public.notifications (
    recipient_id,title,body,notification_type,related_entity_type,related_entity_id
  )
  select p.id,
         'Nova resposta de aluno',
         coalesce(v_student_name,'Um aluno')||' respondeu à atividade "'||coalesce(v_activity_title,'Atividade')||'".',
         'student_response',
         'student_response',
         new.id
  from public.profiles p
  where p.role='admin'
  on conflict (recipient_id,related_entity_type,related_entity_id)
    where related_entity_id is not null
  do nothing;

  return new;
end;
$$;

drop trigger if exists student_response_admin_notifications on public.student_responses;
create trigger student_response_admin_notifications
after insert on public.student_responses
for each row execute function public.notify_admins_after_student_response();

revoke all on function public.notify_students_for_released_activity(uuid,uuid) from public, anon, authenticated;
revoke all on function public.notify_students_after_activity_release_batch_change() from public, anon, authenticated;
revoke all on function public.notify_students_after_released_activity_insert() from public, anon, authenticated;
revoke all on function public.notify_admins_after_student_response() from public, anon, authenticated;

commit;

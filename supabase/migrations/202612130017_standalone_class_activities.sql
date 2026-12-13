-- Standalone activities assigned directly to a class, independent of the library.
-- Legacy unit-linked activities remain supported through the fallback branches.

alter table public.activities add column if not exists class_id uuid references public.classes(id);
alter table public.activities alter column unit_version_id drop not null;

create index if not exists activities_class_active_position_idx
  on public.activities(class_id, active, position) where class_id is not null;

drop policy if exists "activities_read_authenticated" on public.activities;
create policy "activities_read_authenticated" on public.activities
for select to authenticated
using (
  (select public.is_admin())
  or (
    (select public.is_active_student())
    and exists (
      select 1 from public.enrollments e
      where e.student_id=(select auth.uid()) and e.status='active'
        and (
          (activities.class_id is not null and activities.class_id=e.class_id)
          or (
            activities.class_id is null
            and exists (
              select 1
              from public.unit_versions uv
              join public.units u on u.id=uv.unit_id
              join public.unit_releases ur on ur.unit_id=u.id and ur.class_id=e.class_id
              join public.class_modules cm on cm.class_id=e.class_id and cm.module_id=u.module_id
              where uv.id=activities.unit_version_id
            )
          )
        )
    )
  )
);

drop policy if exists "activity_items_read_released" on public.activity_items;
create policy "activity_items_read_released" on public.activity_items
for select to authenticated
using (
  (select public.is_admin())
  or exists (
    select 1
    from public.activities a
    join public.enrollments e
      on e.status='active'
     and e.student_id=(select auth.uid())
     and (
       (a.class_id is not null and a.class_id=e.class_id)
       or (
         a.class_id is null
         and exists (
           select 1
           from public.unit_versions uv
           join public.units u on u.id=uv.unit_id
           join public.unit_releases ur on ur.unit_id=u.id and ur.class_id=e.class_id
           join public.class_modules cm on cm.class_id=e.class_id and cm.module_id=u.module_id
           where uv.id=a.unit_version_id
         )
       )
     )
    where a.id=activity_items.activity_id and a.active=true
  )
);

-- Each activity belongs to one class. Students answer open questions in English.
-- Teacher reference answers are optional and remain hidden by activity_item_keys RLS.
create or replace function public.create_class_activity_with_questions(
  p_class_id uuid,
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
begin
  if not (select public.is_admin()) then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  if not exists(select 1 from public.classes where id=p_class_id) then
    raise exception 'Class not found' using errcode='23503';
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
    class_id,unit_version_id,title,instructions,position,active,activity_type,activity_phase,due_at
  )
  values (
    p_class_id,null,trim(p_title),
    coalesce(nullif(trim(p_instructions),''),'Responda às perguntas em inglês.'),
    coalesce((select max(position)+1 from public.activities where class_id=p_class_id),1),
    true,'question_answer','review',p_due_at
  )
  returning id into v_activity_id;

  for v_question in select value from jsonb_array_elements(p_questions)
  loop
    v_position:=v_position+1;
    if char_length(trim(coalesce(v_question->>'prompt',''))) not between 1 and 2000 then
      raise exception 'Every question must contain 1 to 2000 characters' using errcode='22023';
    end if;

    v_expected_answer:=nullif(trim(coalesce(v_question->>'expected_answer','')),'');
    if v_expected_answer is not null and char_length(v_expected_answer)>4000 then
      raise exception 'Reference answers must contain at most 4000 characters' using errcode='22023';
    end if;

    insert into public.activity_items(activity_id,item_type,prompt,position)
    values(v_activity_id,'open',trim(v_question->>'prompt'),v_position)
    returning id into v_item_id;

    if v_expected_answer is not null then
      insert into public.activity_item_keys(activity_item_id,expected_answer)
      values(v_item_id,v_expected_answer);
    end if;
  end loop;

  return v_activity_id;
end;
$$;

revoke all on function public.create_class_activity_with_questions(uuid,text,text,timestamptz,jsonb) from public,anon;
grant execute on function public.create_class_activity_with_questions(uuid,text,text,timestamptz,jsonb) to authenticated;

-- Preserve three attempts and teacher-reviewed retries for both direct class assignments
-- and older activities that were released through the library.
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
begin
  if v_student_id is null then
    raise exception 'Authentication required' using errcode='28000';
  end if;
  if p_response_text is null or char_length(p_response_text)<1 or char_length(p_response_text)>12000 then
    raise exception 'Response text must contain between 1 and 12000 characters' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_enrollment_id::text||':'||p_activity_id::text,0));

  if not exists (
    select 1
    from public.enrollments e
    join public.activities a on a.id=p_activity_id and a.active=true
    where e.id=p_enrollment_id
      and e.student_id=v_student_id
      and e.status='active'
      and (
        (a.class_id is not null and a.class_id=e.class_id)
        or (
          a.class_id is null
          and exists (
            select 1
            from public.unit_versions uv
            join public.units u on u.id=uv.unit_id
            join public.unit_releases ur on ur.unit_id=u.id and ur.class_id=e.class_id
            join public.class_modules cm on cm.class_id=e.class_id and cm.module_id=u.module_id
            where uv.id=a.unit_version_id
          )
        )
      )
  ) then
    raise exception 'Activity is not available for this active enrollment' using errcode='42501';
  end if;

  select coalesce(max(r.attempt_number),0)+1 into v_next_attempt
  from public.student_responses r
  where r.enrollment_id=p_enrollment_id and r.activity_id=p_activity_id;

  if v_next_attempt>3 then
    raise exception 'Maximum of three attempts reached' using errcode='22023';
  end if;

  if v_next_attempt>1 and not exists (
    select 1
    from public.student_responses previous
    join public.evaluation_attempts evaluation on evaluation.response_id=previous.id
    where previous.enrollment_id=p_enrollment_id
      and previous.activity_id=p_activity_id
      and previous.attempt_number=v_next_attempt-1
      and previous.attempt_number=(
        select max(r.attempt_number)
        from public.student_responses r
        where r.enrollment_id=p_enrollment_id and r.activity_id=p_activity_id
      )
      and evaluation.evaluator='teacher'
      and evaluation.published_at is not null
  ) then
    raise exception 'The previous attempt must be evaluated by the teacher before retrying' using errcode='42501';
  end if;

  insert into public.student_responses(enrollment_id,activity_id,response_text,attempt_number)
  values(p_enrollment_id,p_activity_id,p_response_text,v_next_attempt)
  returning * into v_response;

  return v_response;
end;
$$;

revoke all on function public.submit_student_response(uuid,uuid,text) from public,anon;
grant execute on function public.submit_student_response(uuid,uuid,text) to authenticated;

-- Legacy preparation bookkeeping safely ignores standalone activities without a unit version.
create or replace function public.mark_preparation_complete_after_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phase text;
  v_legacy_type text;
  v_unit_id uuid;
begin
  select a.activity_phase,a.activity_type,uv.unit_id
    into v_phase,v_legacy_type,v_unit_id
  from public.activities a
  left join public.unit_versions uv on uv.id=a.unit_version_id
  where a.id=new.activity_id;

  if (v_phase='preparation' or v_legacy_type='preparation') and v_unit_id is not null then
    insert into public.student_preparations(enrollment_id,unit_id,completed_at)
    values(new.enrollment_id,v_unit_id,now())
    on conflict(enrollment_id,unit_id)
    do update set completed_at=coalesce(student_preparations.completed_at,excluded.completed_at);
  end if;
  return new;
end;
$$;

-- Move demo activities to the new independent class assignment model.
update public.activities
set class_id=case
  when id in (
    'd3300000-0000-4000-8000-000000000001',
    'd3300000-0000-4000-8000-000000000002',
    'd3300000-0000-4000-8000-000000000006'
  ) then 'd3100000-0000-4000-8000-000000000001'::uuid
  when id in (
    'd3300000-0000-4000-8000-000000000003',
    'd3300000-0000-4000-8000-000000000004'
  ) then 'd3100000-0000-4000-8000-000000000003'::uuid
  when id='d3300000-0000-4000-8000-000000000005'
    then 'd3100000-0000-4000-8000-000000000002'::uuid
  else class_id
end,
unit_version_id=null,
activity_phase='review',
activity_type='question_answer'
where id between
  'd3300000-0000-4000-8000-000000000001'::uuid
  and 'd3300000-0000-4000-8000-000000000006'::uuid;

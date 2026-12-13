-- Separate pedagogical phase from activity format and enforce attempt sequencing server-side.
alter table public.activities
  add column if not exists activity_phase text not null default 'practice'
  check (activity_phase in ('preparation','live_class','assessment','review'));

create or replace function public.create_activity_with_items(
  p_unit_version_id uuid,
  p_title text,
  p_instructions text,
  p_activity_type text,
  p_activity_phase text,
  p_due_at timestamptz,
  p_items jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_activity_id uuid;
  v_item_id uuid;
  v_item jsonb;
  v_position integer := 0;
begin
  if not (select public.is_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_title is null or char_length(trim(p_title)) not between 1 and 160 then
    raise exception 'Activity title must contain 1 to 160 characters' using errcode = '22023';
  end if;
  if p_activity_type not in ('word_bank','translation','sentence_building','question_answer','listening','conversation','review') then
    raise exception 'Invalid activity format' using errcode = '22023';
  end if;
  if p_activity_phase not in ('preparation','live_class','assessment','review') then
    raise exception 'Invalid pedagogical phase' using errcode = '22023';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'Provide between 1 and 30 activity items' using errcode = '22023';
  end if;
  if not exists (select 1 from public.unit_versions where id = p_unit_version_id) then
    raise exception 'Unit version not found' using errcode = '23503';
  end if;

  insert into public.activities(unit_version_id,title,instructions,active,activity_type,activity_phase,due_at)
  values(p_unit_version_id,trim(p_title),coalesce(nullif(trim(p_instructions),''),'Responda aos itens abaixo.'),true,p_activity_type,p_activity_phase,p_due_at)
  returning id into v_activity_id;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_position:=v_position+1;
    if coalesce(v_item->>'item_type','') not in ('vocabulary','sentence','open') then
      raise exception 'Invalid activity item type' using errcode = '22023';
    end if;
    if char_length(trim(coalesce(v_item->>'prompt',''))) not between 1 and 2000
       or char_length(trim(coalesce(v_item->>'expected_answer',''))) not between 1 and 4000 then
      raise exception 'Each item needs a prompt and expected answer' using errcode = '22023';
    end if;
    insert into public.activity_items(activity_id,item_type,prompt,context,position)
    values(v_activity_id,v_item->>'item_type',trim(v_item->>'prompt'),nullif(trim(v_item->>'context'),''),v_position)
    returning id into v_item_id;
    insert into public.activity_item_keys(activity_item_id,expected_answer,notes,alternate_answers)
    values(v_item_id,trim(v_item->>'expected_answer'),nullif(trim(v_item->>'notes'),''),
      case when jsonb_typeof(v_item->'alternate_answers')='array' then v_item->'alternate_answers' else '[]'::jsonb end);
  end loop;
  return v_activity_id;
end;
$$;
revoke all on function public.create_activity_with_items(uuid,text,text,text,text,timestamptz,jsonb) from public,anon;
grant execute on function public.create_activity_with_items(uuid,text,text,text,text,timestamptz,jsonb) to authenticated;

-- A second or third attempt is allowed only after the previous attempt has a published teacher evaluation.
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
  if v_student_id is null then raise exception 'Authentication required' using errcode = '28000'; end if;
  if p_response_text is null or char_length(p_response_text)<1 or char_length(p_response_text)>12000 then
    raise exception 'Response text must contain between 1 and 12000 characters' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_enrollment_id::text||':'||p_activity_id::text,0));
  if not exists(
    select 1 from public.enrollments e
    join public.activities a on a.id=p_activity_id and a.active=true
    join public.unit_versions uv on uv.id=a.unit_version_id
    join public.units u on u.id=uv.unit_id
    join public.unit_releases ur on ur.unit_id=u.id and ur.class_id=e.class_id
    join public.class_modules cm on cm.class_id=e.class_id and cm.module_id=u.module_id
    where e.id=p_enrollment_id and e.student_id=v_student_id and e.status='active'
  ) then raise exception 'Activity is not available for this active enrollment' using errcode = '42501'; end if;

  select coalesce(max(r.attempt_number),0)+1 into v_next_attempt
  from public.student_responses r where r.enrollment_id=p_enrollment_id and r.activity_id=p_activity_id;
  if v_next_attempt>3 then raise exception 'Maximum of three attempts reached' using errcode = '22023'; end if;
  if v_next_attempt>1 and not exists(
    select 1 from public.student_responses previous
    join public.evaluation_attempts evaluation on evaluation.response_id=previous.id
    where previous.enrollment_id=p_enrollment_id and previous.activity_id=p_activity_id
      and previous.attempt_number=v_next_attempt-1
      and previous.attempt_number=(select max(r.attempt_number) from public.student_responses r where r.enrollment_id=p_enrollment_id and r.activity_id=p_activity_id)
      and evaluation.evaluator='teacher' and evaluation.published_at is not null
  ) then raise exception 'The previous attempt must be evaluated by the teacher before retrying' using errcode = '42501'; end if;

  insert into public.student_responses(enrollment_id,activity_id,response_text,attempt_number)
  values(p_enrollment_id,p_activity_id,p_response_text,v_next_attempt) returning * into v_response;
  return v_response;
end;
$$;
revoke all on function public.submit_student_response(uuid,uuid,text) from public,anon;
grant execute on function public.submit_student_response(uuid,uuid,text) to authenticated;

create or replace function public.mark_preparation_complete_after_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_phase text; v_legacy_type text; v_unit_id uuid;
begin
  select a.activity_phase,a.activity_type,uv.unit_id into v_phase,v_legacy_type,v_unit_id
  from public.activities a join public.unit_versions uv on uv.id=a.unit_version_id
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

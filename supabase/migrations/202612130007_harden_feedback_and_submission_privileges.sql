-- Harden direct client privileges and align RPCs with the existing activity types.
-- Student submissions and preparation completion remain RPC-only.

create or replace function public.create_activity_with_items(
  p_unit_version_id uuid,
  p_title text,
  p_instructions text,
  p_activity_type text,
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
    raise exception 'Invalid activity type' using errcode = '22023';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'Provide between 1 and 30 activity items' using errcode = '22023';
  end if;
  if not exists (select 1 from public.unit_versions where id = p_unit_version_id) then
    raise exception 'Unit version not found' using errcode = '23503';
  end if;

  insert into public.activities (unit_version_id,title,instructions,active,activity_type,due_at)
  values (p_unit_version_id,trim(p_title),coalesce(nullif(trim(p_instructions),''),'Responda aos itens abaixo.'),true,p_activity_type,p_due_at)
  returning id into v_activity_id;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_position := v_position + 1;
    if coalesce(v_item->>'item_type','') not in ('vocabulary','sentence','open') then
      raise exception 'Invalid activity item type' using errcode = '22023';
    end if;
    if char_length(trim(coalesce(v_item->>'prompt',''))) not between 1 and 2000
       or char_length(trim(coalesce(v_item->>'expected_answer',''))) not between 1 and 4000 then
      raise exception 'Each item needs a prompt and expected answer' using errcode = '22023';
    end if;

    insert into public.activity_items(activity_id,item_type,prompt,context,position)
    values (v_activity_id,v_item->>'item_type',trim(v_item->>'prompt'),nullif(trim(v_item->>'context'),''),v_position)
    returning id into v_item_id;

    insert into public.activity_item_keys(activity_item_id,expected_answer,notes,alternate_answers)
    values (
      v_item_id,trim(v_item->>'expected_answer'),nullif(trim(v_item->>'notes'),''),
      case when jsonb_typeof(v_item->'alternate_answers')='array' then v_item->'alternate_answers' else '[]'::jsonb end
    );
  end loop;

  return v_activity_id;
end;
$$;

create or replace function public.create_module_for_course(
  p_course_id uuid,
  p_title text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_module_id uuid;
begin
  if not (select public.is_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_title is null or char_length(trim(p_title)) not between 1 and 160 then
    raise exception 'Module title must contain 1 to 160 characters' using errcode = '22023';
  end if;
  if not exists(select 1 from public.courses where id=p_course_id) then
    raise exception 'Course not found' using errcode = '23503';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_course_id::text, 1));
  insert into public.modules(course_id,title,position)
  values (
    p_course_id,trim(p_title),
    coalesce((select max(position)+1 from public.modules where course_id=p_course_id),1)
  )
  returning id into v_module_id;

  return v_module_id;
end;
$$;

revoke all on function public.create_activity_with_items(uuid,text,text,text,timestamptz,jsonb) from public,anon;
grant execute on function public.create_activity_with_items(uuid,text,text,text,timestamptz,jsonb) to authenticated;
revoke all on function public.create_module_for_course(uuid,text) from public,anon;
grant execute on function public.create_module_for_course(uuid,text) to authenticated;

-- Remove the older unconditional trigger: only a teacher-published correction
-- must notify the student. AI suggestions are not published feedback.
drop trigger if exists evaluation_attempts_notify_student on public.evaluation_attempts;

create or replace function public.notify_student_after_feedback()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_recipient_id uuid;
  v_activity_title text;
begin
  if new.published_at is null or new.evaluator <> 'teacher' then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.published_at is not null then
    return new;
  end if;

  select e.student_id,a.title into v_recipient_id,v_activity_title
  from public.student_responses r
  join public.enrollments e on e.id=r.enrollment_id
  join public.activities a on a.id=r.activity_id
  where r.id=new.response_id;

  if v_recipient_id is not null then
    insert into public.notifications(
      recipient_id,title,body,notification_type,related_entity_type,related_entity_id
    )
    values (
      v_recipient_id,
      'Atividade corrigida',
      'Sua atividade "'||coalesce(v_activity_title,'Atividade')||'" recebeu feedback do professor.',
      'activity_feedback','evaluation_attempt',new.id
    )
    on conflict(recipient_id,related_entity_type,related_entity_id)
      where related_entity_id is not null
    do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists evaluation_published_notification on public.evaluation_attempts;
create trigger evaluation_published_notification
after insert or update on public.evaluation_attempts
for each row execute function public.notify_student_after_feedback();

create unique index if not exists evaluation_one_published_teacher_per_response_idx
  on public.evaluation_attempts(response_id)
  where evaluator='teacher' and published_at is not null;

-- Restore the restrictive permissions from the prior student-security migration.
revoke insert,update on public.student_responses from authenticated;
grant select on public.student_responses to authenticated;
revoke insert,update on public.student_preparations from authenticated;
grant select on public.student_preparations to authenticated;
revoke update on public.notifications from authenticated;
grant select on public.notifications to authenticated;
grant update (is_read,is_completed) on public.notifications to authenticated;

-- Teachers can publish evaluations, students can only read their own rows by RLS.
grant select,insert on public.evaluation_attempts to authenticated;

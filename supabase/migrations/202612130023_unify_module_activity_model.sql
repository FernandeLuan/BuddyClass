-- Consolidate Buddy Class on teacher-authored, module-owned activities released by batch.
-- Historical migrations stay immutable; this migration removes their obsolete runtime schema.
begin;

drop trigger if exists student_preparation_completed_after_response on public.student_responses;
drop function if exists public.mark_preparation_complete_after_submission();
drop function if exists public.create_activity_with_items(uuid,text,text,text,timestamptz,jsonb);
drop function if exists public.create_unit_with_version(uuid,text,text);
drop function if exists public.release_unit_to_class(uuid,uuid);
drop function if exists public.create_class_activity_with_questions(uuid,text,text,timestamptz,jsonb);

delete from public.notifications n
where n.related_entity_type='evaluation_attempt'
  and n.related_entity_id in (
    select ea.id from public.evaluation_attempts ea
    join public.student_responses sr on sr.id=ea.response_id
    join public.activities a on a.id=sr.activity_id
    where a.module_id is null
  );
delete from public.evaluation_attempts ea
where ea.response_id in (
  select sr.id from public.student_responses sr
  join public.activities a on a.id=sr.activity_id where a.module_id is null
);
delete from public.student_responses sr
where sr.activity_id in (select id from public.activities where module_id is null);
delete from public.activities where module_id is null;
delete from public.activity_release_batches where module_id is null;

drop policy if exists "activities_read_authenticated" on public.activities;
drop policy if exists "activity_items_read_released" on public.activity_items;
drop policy if exists "activity_release_batches_admin_read" on public.activity_release_batches;
drop policy if exists "activity_release_batch_items_read_released" on public.activity_release_batch_items;

alter table public.activities
  drop column if exists class_id cascade,
  drop column if exists release_batch_id cascade,
  drop column if exists unit_version_id cascade,
  drop column if exists activity_type cascade,
  drop column if exists activity_phase cascade;
alter table public.activities alter column module_id set not null;
alter table public.activity_items drop column if exists item_type cascade;
alter table public.activity_release_batches alter column module_id set not null;

drop table if exists public.student_preparations cascade;
drop table if exists public.learning_materials cascade;
drop table if exists public.unit_sections cascade;
drop table if exists public.unit_releases cascade;
alter table public.units drop constraint if exists units_current_version_fk;
drop table if exists public.unit_versions cascade;
drop table if exists public.units cascade;

create policy "activities_read_authenticated" on public.activities
for select to authenticated
using (
  (select public.is_admin())
  or (
    activities.active=true and (select public.is_active_student())
    and exists (
      select 1
      from public.enrollments e
      join public.class_modules cm on cm.class_id=e.class_id and cm.module_id=activities.module_id
      join public.activity_release_batch_items bi on bi.activity_id=activities.id
      join public.activity_release_batches b on b.id=bi.batch_id
        and b.class_id=e.class_id and b.module_id=activities.module_id and b.status='released'
      where e.student_id=(select auth.uid()) and e.status='active'
    )
  )
);

create policy "activity_items_read_released" on public.activity_items
for select to authenticated
using (
  (select public.is_admin())
  or exists (
    select 1
    from public.activities a
    join public.enrollments e on e.student_id=(select auth.uid()) and e.status='active'
    join public.class_modules cm on cm.class_id=e.class_id and cm.module_id=a.module_id
    join public.activity_release_batch_items bi on bi.activity_id=a.id
    join public.activity_release_batches b on b.id=bi.batch_id
      and b.class_id=e.class_id and b.module_id=a.module_id and b.status='released'
    where a.id=activity_items.activity_id and a.active=true
  )
);

create policy "activity_release_batches_admin_read" on public.activity_release_batches
for select to authenticated
using (
  (select public.is_admin())
  or (
    status='released' and (select public.is_active_student())
    and exists (
      select 1
      from public.enrollments e
      join public.class_modules cm on cm.class_id=e.class_id and cm.module_id=activity_release_batches.module_id
      where e.class_id=activity_release_batches.class_id
        and e.student_id=(select auth.uid()) and e.status='active'
    )
  )
);

create policy "activity_release_batch_items_read_released" on public.activity_release_batch_items
for select to authenticated
using (
  (select public.is_admin())
  or exists (
    select 1
    from public.activity_release_batches b
    join public.enrollments e on e.class_id=b.class_id
      and e.student_id=(select auth.uid()) and e.status='active'
    join public.class_modules cm on cm.class_id=e.class_id and cm.module_id=b.module_id
    where b.id=activity_release_batch_items.batch_id
      and b.status='released' and (select public.is_active_student())
  )
);

create or replace function public.create_module_activity_with_questions(
  p_module_id uuid,p_title text,p_instructions text,p_due_at timestamptz,p_questions jsonb
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_activity_id uuid; v_item_id uuid; v_question jsonb; v_position integer:=0; v_expected_answer text;
begin
  if not (select public.is_admin()) then raise exception 'Admin access required' using errcode='42501'; end if;
  if not exists(select 1 from public.modules where id=p_module_id and archived_at is null) then
    raise exception 'Active module not found' using errcode='23503';
  end if;
  if p_title is null or char_length(trim(p_title)) not between 1 and 160 then
    raise exception 'Activity title must contain 1 to 160 characters' using errcode='22023';
  end if;
  if p_questions is null or jsonb_typeof(p_questions) is distinct from 'array' then
    raise exception 'Questions must be an array' using errcode='22023';
  end if;
  if jsonb_array_length(p_questions) not between 1 and 30 then
    raise exception 'Provide between 1 and 30 questions' using errcode='22023';
  end if;

  insert into public.activities(module_id,title,instructions,position,active,due_at)
  values(p_module_id,trim(p_title),coalesce(nullif(trim(p_instructions),''),'Responda às perguntas em inglês.'),
    coalesce((select max(position)+1 from public.activities where module_id=p_module_id),1),false,p_due_at)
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
    insert into public.activity_items(activity_id,prompt,position)
    values(v_activity_id,trim(v_question->>'prompt'),v_position) returning id into v_item_id;
    if v_expected_answer is not null then
      insert into public.activity_item_keys(activity_item_id,expected_answer)
      values(v_item_id,v_expected_answer);
    end if;
  end loop;
  return v_activity_id;
end;
$$;
revoke all on function public.create_module_activity_with_questions(uuid,text,text,timestamptz,jsonb) from public,anon;
grant execute on function public.create_module_activity_with_questions(uuid,text,text,timestamptz,jsonb) to authenticated;

create or replace function public.release_activity_batch(p_batch_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_batch public.activity_release_batches; v_activity_count integer;
begin
  if not (select public.is_admin()) then raise exception 'Admin access required' using errcode='42501'; end if;
  select * into v_batch from public.activity_release_batches where id=p_batch_id for update;
  if not found then raise exception 'Activity batch not found' using errcode='P0002'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_batch.class_id::text,0));
  select * into v_batch from public.activity_release_batches where id=p_batch_id for update;
  if v_batch.status='released' then raise exception 'This activity batch has already been released' using errcode='22023'; end if;
  if not exists(select 1 from public.class_modules where class_id=v_batch.class_id and module_id=v_batch.module_id) then
    raise exception 'The module is no longer linked to this class' using errcode='23503';
  end if;
  if exists(select 1 from public.activity_release_batches earlier
    where earlier.class_id=v_batch.class_id and earlier.module_id=v_batch.module_id
      and earlier.status='draft' and earlier.batch_number<v_batch.batch_number) then
    raise exception 'Release the earlier activity batch first' using errcode='22023';
  end if;
  select count(*) into v_activity_count
  from public.activity_release_batch_items bi join public.activities a on a.id=bi.activity_id
  where bi.batch_id=v_batch.id and a.module_id=v_batch.module_id;
  if v_activity_count<1 or v_activity_count>4 then
    raise exception 'A batch must contain between one and four activities from its module' using errcode='22023';
  end if;
  update public.activity_release_batches set status='released',released_at=now() where id=v_batch.id;
  update public.activities a set active=true
  from public.activity_release_batch_items bi
  where bi.batch_id=v_batch.id and bi.activity_id=a.id and a.module_id=v_batch.module_id;
  return jsonb_build_object('batch_id',v_batch.id,'batch_number',v_batch.batch_number,'activity_count',v_activity_count,'released_at',now());
end;
$$;
revoke all on function public.release_activity_batch(uuid) from public,anon;
grant execute on function public.release_activity_batch(uuid) to authenticated;

create or replace function public.submit_student_response(p_enrollment_id uuid,p_activity_id uuid,p_response_text text)
returns public.student_responses language plpgsql security definer set search_path = '' as $$
declare
  v_student_id uuid:=(select auth.uid()); v_next_attempt smallint; v_response public.student_responses;
begin
  if v_student_id is null then raise exception 'Authentication required' using errcode='28000'; end if;
  if p_response_text is null or char_length(p_response_text)<1 or char_length(p_response_text)>12000 then
    raise exception 'Response text must contain between 1 and 12000 characters' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_enrollment_id::text||':'||p_activity_id::text,0));
  if not exists(
    select 1 from public.enrollments e
    join public.activities a on a.id=p_activity_id and a.active=true
    join public.class_modules cm on cm.class_id=e.class_id and cm.module_id=a.module_id
    join public.activity_release_batch_items bi on bi.activity_id=a.id
    join public.activity_release_batches b on b.id=bi.batch_id
      and b.class_id=e.class_id and b.module_id=a.module_id and b.status='released'
    where e.id=p_enrollment_id and e.student_id=v_student_id and e.status='active'
  ) then raise exception 'Activity is not available for this active enrollment' using errcode='42501'; end if;
  select coalesce(max(r.attempt_number),0)+1 into v_next_attempt
  from public.student_responses r where r.enrollment_id=p_enrollment_id and r.activity_id=p_activity_id;
  if v_next_attempt>3 then raise exception 'Maximum of three attempts reached' using errcode='22023'; end if;
  if v_next_attempt>1 and not exists(
    select 1 from public.student_responses previous
    join public.evaluation_attempts evaluation on evaluation.response_id=previous.id
    where previous.enrollment_id=p_enrollment_id and previous.activity_id=p_activity_id
      and previous.attempt_number=v_next_attempt-1
      and previous.attempt_number=(select max(r.attempt_number) from public.student_responses r
        where r.enrollment_id=p_enrollment_id and r.activity_id=p_activity_id)
      and evaluation.evaluator='teacher' and evaluation.published_at is not null
  ) then
    raise exception 'The previous attempt must be evaluated by the teacher before retrying' using errcode='42501';
  end if;
  insert into public.student_responses(enrollment_id,activity_id,response_text,attempt_number)
  values(p_enrollment_id,p_activity_id,p_response_text,v_next_attempt) returning * into v_response;
  return v_response;
end;
$$;
revoke all on function public.submit_student_response(uuid,uuid,text) from public,anon;
grant execute on function public.submit_student_response(uuid,uuid,text) to authenticated;

commit;

-- Activities are authored for a module, then released to each class in batches of four.
-- Legacy class-bound and unit-release activities remain supported.

alter table public.activities
  add column if not exists module_id uuid references public.modules(id) on delete restrict;

create index if not exists activities_module_position_idx
  on public.activities(module_id,position) where module_id is not null;

alter table public.activity_release_batches
  add column if not exists module_id uuid references public.modules(id) on delete restrict;

create index if not exists activity_release_batches_class_module_idx
  on public.activity_release_batches(class_id,module_id,batch_number,status);

create table if not exists public.activity_release_batch_items (
  batch_id uuid not null references public.activity_release_batches(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  position integer not null check (position > 0),
  primary key (batch_id,activity_id),
  unique (batch_id,position)
);

create index if not exists activity_release_batch_items_activity_idx
  on public.activity_release_batch_items(activity_id,batch_id);

alter table public.activity_release_batch_items enable row level security;

drop policy if exists "activity_release_batches_admin_read" on public.activity_release_batches;
create policy "activity_release_batches_admin_read"
on public.activity_release_batches
for select to authenticated
using (
  (select public.is_admin())
  or (
    status='released'
    and exists (
      select 1 from public.enrollments e
      where e.class_id=activity_release_batches.class_id
        and e.student_id=(select auth.uid())
        and e.status='active'
    )
  )
);

drop policy if exists "activity_release_batch_items_read_released" on public.activity_release_batch_items;
create policy "activity_release_batch_items_read_released"
on public.activity_release_batch_items
for select to authenticated
using (
  (select public.is_admin())
  or exists (
    select 1
    from public.activity_release_batches b
    join public.enrollments e
      on e.class_id=b.class_id
     and e.student_id=(select auth.uid())
     and e.status='active'
    where b.id=activity_release_batch_items.batch_id
      and b.status='released'
  )
);

grant select on public.activity_release_batches,public.activity_release_batch_items to authenticated;

-- Create content independently of a class. The module is the permanent content owner.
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
    class_id,module_id,unit_version_id,title,instructions,position,active,
    activity_type,activity_phase,due_at
  )
  values (
    null,p_module_id,null,trim(p_title),
    coalesce(nullif(trim(p_instructions),''),'Responda às perguntas em inglês.'),
    coalesce((select max(position)+1 from public.activities where module_id=p_module_id),1),
    false,'question_answer','review',p_due_at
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

revoke all on function public.create_module_activity_with_questions(uuid,text,text,timestamptz,jsonb) from public,anon;
grant execute on function public.create_module_activity_with_questions(uuid,text,text,timestamptz,jsonb) to authenticated;

-- Build a class-specific batch from activities owned by the selected module.
-- A module activity can be reused by more than one class without duplicating content.
create or replace function public.create_module_activity_batch(
  p_class_id uuid,
  p_module_id uuid,
  p_activity_ids uuid[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_batch_id uuid;
  v_batch_number integer;
  v_count integer;
begin
  if not (select public.is_admin()) then
    raise exception 'Admin access required' using errcode='42501';
  end if;

  if p_activity_ids is null or cardinality(p_activity_ids) not between 1 and 4 then
    raise exception 'A batch must contain between one and four activities' using errcode='22023';
  end if;

  if (select count(distinct x.id) from unnest(p_activity_ids) as x(id)) <> cardinality(p_activity_ids) then
    raise exception 'The same activity cannot be added twice to a batch' using errcode='22023';
  end if;

  if not exists(select 1 from public.classes where id=p_class_id and status='active') then
    raise exception 'Active class not found' using errcode='23503';
  end if;

  if not exists(
    select 1 from public.class_modules
    where class_id=p_class_id and module_id=p_module_id
  ) then
    raise exception 'This module is not linked to the selected class' using errcode='23503';
  end if;

  select count(*) into v_count
  from public.activities a
  where a.id=any(p_activity_ids) and a.module_id=p_module_id;

  if v_count <> cardinality(p_activity_ids) then
    raise exception 'Every selected activity must belong to the chosen module' using errcode='22023';
  end if;

  if exists(
    select 1
    from public.activity_release_batch_items bi
    join public.activity_release_batches b on b.id=bi.batch_id
    where bi.activity_id=any(p_activity_ids)
      and b.class_id=p_class_id
  ) then
    raise exception 'One or more activities are already assigned to this class' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_class_id::text||':'||p_module_id::text,0));

  select coalesce(max(batch_number),0)+1 into v_batch_number
  from public.activity_release_batches
  where class_id=p_class_id;

  insert into public.activity_release_batches(class_id,module_id,batch_number,status)
  values(p_class_id,p_module_id,v_batch_number,'draft')
  returning id into v_batch_id;

  insert into public.activity_release_batch_items(batch_id,activity_id,position)
  select v_batch_id,x.id,x.ordinality::integer
  from unnest(p_activity_ids) with ordinality as x(id,ordinality);

  return v_batch_id;
end;
$$;

revoke all on function public.create_module_activity_batch(uuid,uuid,uuid[]) from public,anon;
grant execute on function public.create_module_activity_batch(uuid,uuid,uuid[]) to authenticated;

-- Extend release to support class/module batches while preserving the legacy class batch flow.
create or replace function public.release_activity_batch(p_batch_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_batch public.activity_release_batches;
  v_activity_count integer;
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

  perform pg_advisory_xact_lock(hashtextextended(v_batch.class_id::text||':'||coalesce(v_batch.module_id::text,'legacy'),0));

  if v_batch.status='released' then
    raise exception 'This activity batch has already been released' using errcode='22023';
  end if;

  if exists(
    select 1 from public.activity_release_batches earlier
    where earlier.class_id=v_batch.class_id
      and earlier.module_id is not distinct from v_batch.module_id
      and earlier.status='draft'
      and earlier.batch_number<v_batch.batch_number
  ) then
    raise exception 'Release the earlier activity batch first' using errcode='22023';
  end if;

  if v_batch.module_id is not null then
    select count(*) into v_activity_count
    from public.activity_release_batch_items
    where batch_id=v_batch.id;
  else
    select count(*) into v_activity_count
    from public.activities where release_batch_id=v_batch.id;
  end if;

  if v_activity_count<1 or v_activity_count>4 then
    raise exception 'A batch must contain between one and four activities' using errcode='22023';
  end if;

  update public.activity_release_batches
  set status='released',released_at=now()
  where id=v_batch.id;

  if v_batch.module_id is not null then
    update public.activities a
    set active=true
    where exists(
      select 1 from public.activity_release_batch_items bi
      where bi.batch_id=v_batch.id and bi.activity_id=a.id
    );
  else
    update public.activities set active=true where release_batch_id=v_batch.id;
  end if;

  return jsonb_build_object(
    'batch_id',v_batch.id,
    'batch_number',v_batch.batch_number,
    'activity_count',v_activity_count,
    'released_at',now()
  );
end;
$$;

revoke all on function public.release_activity_batch(uuid) from public,anon;
grant execute on function public.release_activity_batch(uuid) to authenticated;

-- Keep student activity visibility strictly tied to a released batch for their own class.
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
            activities.module_id is not null
            and exists(
              select 1
              from public.class_modules cm
              join public.activity_release_batch_items bi on bi.activity_id=activities.id
              join public.activity_release_batches b on b.id=bi.batch_id
              where cm.class_id=e.class_id
                and cm.module_id=activities.module_id
                and b.class_id=e.class_id
                and b.module_id=activities.module_id
                and b.status='released'
            )
          )
          or (
            activities.class_id is null and activities.module_id is null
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
    where a.id=activity_items.activity_id
      and a.active=true
      and (
        (a.class_id is not null and a.class_id=e.class_id)
        or (
          a.module_id is not null
          and exists(
            select 1
            from public.class_modules cm
            join public.activity_release_batch_items bi on bi.activity_id=a.id
            join public.activity_release_batches b on b.id=bi.batch_id
            where cm.class_id=e.class_id
              and cm.module_id=a.module_id
              and b.class_id=e.class_id
              and b.module_id=a.module_id
              and b.status='released'
          )
        )
        or (
          a.class_id is null and a.module_id is null
          and exists(
            select 1
            from public.unit_versions uv
            join public.units u on u.id=uv.unit_id
            join public.unit_releases ur on ur.unit_id=u.id and ur.class_id=e.class_id
            join public.class_modules cm on cm.class_id=e.class_id and cm.module_id=u.module_id
            where uv.id=a.unit_version_id
          )
        )
      )
  )
);

-- Module activities can only be submitted by an actively enrolled student after their class batch is released.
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
          a.module_id is not null
          and exists(
            select 1
            from public.class_modules cm
            join public.activity_release_batch_items bi on bi.activity_id=a.id
            join public.activity_release_batches b on b.id=bi.batch_id
            where cm.class_id=e.class_id
              and cm.module_id=a.module_id
              and b.class_id=e.class_id
              and b.module_id=a.module_id
              and b.status='released'
          )
        )
        or (
          a.class_id is null and a.module_id is null
          and exists(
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

-- Replace grouped activity batches with explicit per-activity releases per class.
-- Legacy batch records are retained for history and backfilled into individual releases.

begin;

create table if not exists public.activity_releases (
  class_id uuid not null references public.classes(id) on delete cascade,
  module_id uuid not null references public.modules(id) on delete cascade,
  activity_id uuid not null references public.activities(id) on delete cascade,
  released_by uuid references public.profiles(id) on delete set null,
  released_at timestamptz not null default now(),
  primary key (class_id, activity_id)
);

create index if not exists activity_releases_module_class_idx
  on public.activity_releases(module_id, class_id, released_at desc);

alter table public.activity_releases enable row level security;
grant select on public.activity_releases to authenticated;
grant select, insert, update, delete on public.activity_releases to service_role;

drop policy if exists "activity_releases_read_own_class_or_admin" on public.activity_releases;
create policy "activity_releases_read_own_class_or_admin"
on public.activity_releases
for select to authenticated
using (
  (select public.is_admin())
  or (
    (select public.is_active_student())
    and exists (
      select 1
      from public.enrollments e
      join public.class_modules cm
        on cm.class_id=e.class_id and cm.module_id=activity_releases.module_id
      where e.class_id=activity_releases.class_id
        and e.student_id=(select auth.uid())
        and e.status='active'
    )
  )
);

-- Convert all already-released batches into individual class/activity grants.
insert into public.activity_releases(class_id,module_id,activity_id,released_at)
select b.class_id,b.module_id,bi.activity_id,coalesce(b.released_at,now())
from public.activity_release_batches b
join public.activity_release_batch_items bi on bi.batch_id=b.id
join public.activities a on a.id=bi.activity_id and a.module_id=b.module_id
where b.status='released'
on conflict(class_id,activity_id) do nothing;

update public.activities a
set active=true
where exists (
  select 1 from public.activity_releases r
  where r.activity_id=a.id
);

-- The student can read activity content only after this exact activity is
-- released to the student's own active class enrollment.
drop policy if exists "activities_read_authenticated" on public.activities;
create policy "activities_read_authenticated" on public.activities
for select to authenticated
using (
  (select public.is_admin())
  or (
    activities.active=true
    and (select public.is_active_student())
    and exists (
      select 1
      from public.activity_releases r
      join public.enrollments e on e.class_id=r.class_id
      join public.class_modules cm on cm.class_id=e.class_id and cm.module_id=r.module_id
      where r.activity_id=activities.id
        and r.module_id=activities.module_id
        and e.student_id=(select auth.uid())
        and e.status='active'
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
    join public.activity_releases r on r.activity_id=a.id and r.module_id=a.module_id
    join public.enrollments e on e.class_id=r.class_id
      and e.student_id=(select auth.uid()) and e.status='active'
    join public.class_modules cm on cm.class_id=e.class_id and cm.module_id=a.module_id
    where a.id=activity_items.activity_id
      and a.active=true
      and (select public.is_active_student())
  )
);

-- Publish an arbitrary selection of individual activities to one class.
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

-- Keep the legacy RPC safe for old integrations while mirroring its result
-- into the new per-activity release model.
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

-- A safe preview: a student gets the position of every module activity, but
-- receives title and activity ID only for content already released to their class.
create or replace function public.get_student_module_activity_preview()
returns table(
  class_id uuid,
  module_id uuid,
  activity_position integer,
  activity_id uuid,
  activity_title text,
  is_released boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    e.class_id,
    cm.module_id,
    row_number() over (
      partition by e.class_id,cm.module_id
      order by a.position,a.id
    )::integer as activity_position,
    case when r.activity_id is not null then a.id else null end as activity_id,
    case when r.activity_id is not null then a.title else null end as activity_title,
    (r.activity_id is not null) as is_released
  from public.enrollments e
  join public.class_modules cm on cm.class_id=e.class_id
  join public.modules m on m.id=cm.module_id and m.archived_at is null
  join public.activities a on a.module_id=cm.module_id
  left join public.activity_releases r
    on r.class_id=e.class_id and r.module_id=cm.module_id and r.activity_id=a.id
  where e.student_id=(select auth.uid())
    and e.status='active'
    and (select public.is_active_student());
$$;

revoke all on function public.get_student_module_activity_preview() from public,anon;
grant execute on function public.get_student_module_activity_preview() to authenticated;

-- Notifications are emitted once per released activity and class.
create or replace function public.notify_students_after_activity_release_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
begin
  select a.title into v_title
  from public.activities a
  where a.id=new.activity_id and a.module_id=new.module_id;

  insert into public.notifications(
    recipient_id,title,body,notification_type,related_entity_type,related_entity_id
  )
  select e.student_id,
    'Nova atividade disponível',
    'A atividade "'||coalesce(v_title,'Atividade')||'" já está disponível na área de atividades.',
    'activity_released',
    'activity',
    new.activity_id
  from public.enrollments e
  join public.student_profiles sp on sp.profile_id=e.student_id and sp.account_status='active'
  where e.class_id=new.class_id and e.status='active'
  on conflict(recipient_id,related_entity_type,related_entity_id)
    where related_entity_id is not null
  do nothing;

  return new;
end;
$$;

drop trigger if exists activity_release_individual_notification on public.activity_releases;
create trigger activity_release_individual_notification
after insert on public.activity_releases
for each row execute function public.notify_students_after_activity_release_insert();

-- Student submissions validate an individual release, never a grouped batch.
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
  v_student_id uuid:=(select auth.uid());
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

commit;

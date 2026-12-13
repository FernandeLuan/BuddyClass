-- Serialize batch creation and release by class because batch_number is unique per class,
-- even though module-owned activities are assigned to multiple class-specific batches.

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

  -- A class-wide lock protects the class-wide batch number sequence and assignments.
  perform pg_advisory_xact_lock(hashtextextended(p_class_id::text,0));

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

  -- Recheck after acquiring the lock so concurrent requests cannot assign one activity twice.
  if exists(
    select 1
    from public.activity_release_batch_items bi
    join public.activity_release_batches b on b.id=bi.batch_id
    where bi.activity_id=any(p_activity_ids)
      and b.class_id=p_class_id
  ) then
    raise exception 'One or more activities are already assigned to this class' using errcode='22023';
  end if;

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

  perform pg_advisory_xact_lock(hashtextextended(v_batch.class_id::text,0));

  -- Refresh the status after serialization; the row may have been released by
  -- another request while this transaction waited for the class-wide lock.
  select * into v_batch
  from public.activity_release_batches
  where id=p_batch_id
  for update;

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

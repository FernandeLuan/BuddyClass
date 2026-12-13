-- Release activities to each class in batches of up to four.
-- New activities are drafts until a teacher publishes their batch.
-- Existing, already-active class activities are backfilled as released batches.

create table if not exists public.activity_release_batches (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  batch_number integer not null check (batch_number > 0),
  status text not null default 'draft' check (status in ('draft','released')),
  created_at timestamptz not null default now(),
  released_at timestamptz,
  unique (class_id,batch_number)
);

alter table public.activities
  add column if not exists release_batch_id uuid
  references public.activity_release_batches(id) on delete set null;

create index if not exists activities_release_batch_idx
  on public.activities(release_batch_id);

create index if not exists activity_release_batches_class_status_idx
  on public.activity_release_batches(class_id,status,batch_number);

alter table public.activity_release_batches enable row level security;

drop policy if exists "activity_release_batches_admin_read" on public.activity_release_batches;
create policy "activity_release_batches_admin_read"
on public.activity_release_batches
for select to authenticated
using ((select public.is_admin()));

grant select on public.activity_release_batches to authenticated;

-- Preserve access to every class activity already visible before batch releases existed.
with numbered as (
  select id,class_id,
    ((row_number() over(partition by class_id order by created_at,id)-1)/4+1)::integer as batch_number
  from public.activities
  where class_id is not null and active=true and release_batch_id is null
)
insert into public.activity_release_batches(class_id,batch_number,status,released_at)
select distinct class_id,batch_number,'released',now()
from numbered
on conflict(class_id,batch_number) do nothing;

with numbered as (
  select id,class_id,
    ((row_number() over(partition by class_id order by created_at,id)-1)/4+1)::integer as batch_number
  from public.activities
  where class_id is not null and active=true and release_batch_id is null
)
update public.activities a
set release_batch_id=b.id
from numbered n
join public.activity_release_batches b
  on b.class_id=n.class_id and b.batch_number=n.batch_number
where a.id=n.id;

-- Save each activity as a draft and append it to the current batch for its class.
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
  v_batch_id uuid;
  v_item_id uuid;
  v_question jsonb;
  v_position integer := 0;
  v_expected_answer text;
  v_batch_count integer;
  v_next_batch_number integer;
begin
  if not (select public.is_admin()) then
    raise exception 'Admin access required' using errcode='42501';
  end if;
  if not exists(select 1 from public.classes where id=p_class_id and status='active') then
    raise exception 'Active class not found' using errcode='23503';
  end if;
  if p_title is null or char_length(trim(p_title)) not between 1 and 160 then
    raise exception 'Activity title must contain 1 to 160 characters' using errcode='22023';
  end if;
  if p_questions is null
     or jsonb_typeof(p_questions) is distinct from 'array'
     or jsonb_array_length(p_questions) not between 1 and 30 then
    raise exception 'Provide between 1 and 30 questions' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_class_id::text,0));

  select id into v_batch_id
  from public.activity_release_batches
  where class_id=p_class_id and status='draft'
  order by batch_number desc
  limit 1
  for update;

  if v_batch_id is not null then
    select count(*) into v_batch_count
    from public.activities where release_batch_id=v_batch_id;
    if v_batch_count>=4 then v_batch_id:=null; end if;
  end if;

  if v_batch_id is null then
    select coalesce(max(batch_number),0)+1 into v_next_batch_number
    from public.activity_release_batches where class_id=p_class_id;

    insert into public.activity_release_batches(class_id,batch_number,status)
    values(p_class_id,v_next_batch_number,'draft')
    returning id into v_batch_id;
  end if;

  insert into public.activities(
    class_id,unit_version_id,release_batch_id,title,instructions,position,active,
    activity_type,activity_phase,due_at
  )
  values(
    p_class_id,null,v_batch_id,trim(p_title),
    coalesce(nullif(trim(p_instructions),''),'Responda às perguntas em inglês.'),
    coalesce((select max(position)+1 from public.activities where class_id=p_class_id),1),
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

revoke all on function public.create_class_activity_with_questions(uuid,text,text,timestamptz,jsonb) from public,anon;
grant execute on function public.create_class_activity_with_questions(uuid,text,text,timestamptz,jsonb) to authenticated;

-- Publish one batch. Earlier unpublished batches must be released first.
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

  if v_batch.status='released' then
    raise exception 'This activity batch has already been released' using errcode='22023';
  end if;

  if exists(
    select 1 from public.activity_release_batches earlier
    where earlier.class_id=v_batch.class_id
      and earlier.status='draft'
      and earlier.batch_number<v_batch.batch_number
  ) then
    raise exception 'Release the earlier activity batch first' using errcode='22023';
  end if;

  select count(*) into v_activity_count
  from public.activities where release_batch_id=v_batch.id;

  if v_activity_count<1 or v_activity_count>4 then
    raise exception 'A batch must contain between one and four activities' using errcode='22023';
  end if;

  update public.activity_release_batches
  set status='released',released_at=now()
  where id=v_batch.id;

  update public.activities set active=true where release_batch_id=v_batch.id;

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

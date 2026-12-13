-- Complete the pedagogical workflow without duplicating student identity/profile data.
-- Activity prompts are student-visible; answer keys stay teacher-only.

alter table public.activities drop constraint if exists activities_activity_type_check;
alter table public.activities
  add column if not exists activity_type text not null default 'practice',
  add column if not exists due_at timestamptz;
alter table public.activities
  add constraint activities_activity_type_check
  check (activity_type in ('preparation', 'practice', 'assessment'));

create table if not exists public.activity_items (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities(id) on delete cascade,
  item_type text not null check (item_type in ('vocabulary', 'sentence', 'open')),
  prompt text not null check (char_length(prompt) between 1 and 2000),
  context text,
  position integer not null check (position > 0),
  created_at timestamptz not null default now(),
  unique (activity_id, position)
);

create table if not exists public.activity_item_keys (
  activity_item_id uuid primary key references public.activity_items(id) on delete cascade,
  expected_answer text not null check (char_length(expected_answer) between 1 and 4000),
  notes text,
  alternate_answers jsonb not null default '[]'::jsonb
    check (jsonb_typeof(alternate_answers) = 'array')
);

alter table public.evaluation_attempts
  add column if not exists published_at timestamptz,
  add column if not exists created_by uuid references public.profiles(id),
  add column if not exists ai_suggestion jsonb;

alter table public.notifications
  add column if not exists related_entity_type text,
  add column if not exists related_entity_id uuid;

create index if not exists activity_items_activity_position_idx
  on public.activity_items(activity_id, position);
create index if not exists student_responses_submitted_idx
  on public.student_responses(submitted_at desc);
create index if not exists evaluation_attempts_published_response_idx
  on public.evaluation_attempts(response_id, published_at desc)
  where published_at is not null;
create unique index if not exists notifications_unique_related_entity_idx
  on public.notifications(recipient_id, related_entity_type, related_entity_id)
  where related_entity_id is not null;

alter table public.activity_items enable row level security;
alter table public.activity_item_keys enable row level security;

drop policy if exists "activity_items_read_released" on public.activity_items;
create policy "activity_items_read_released" on public.activity_items
for select to authenticated
using (
  (select public.is_admin())
  or exists (
    select 1
    from public.activities a
    join public.unit_versions uv on uv.id = a.unit_version_id
    join public.units u on u.id = uv.unit_id
    join public.unit_releases ur on ur.unit_id = u.id
    join public.class_modules cm on cm.class_id = ur.class_id and cm.module_id = u.module_id
    join public.enrollments e on e.class_id = ur.class_id
    where a.id = activity_items.activity_id
      and a.active = true
      and e.student_id = (select auth.uid())
      and e.status = 'active'
  )
);
drop policy if exists "activity_items_admin_manage" on public.activity_items;
create policy "activity_items_admin_manage" on public.activity_items
for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

drop policy if exists "activity_item_keys_admin_only" on public.activity_item_keys;
create policy "activity_item_keys_admin_only" on public.activity_item_keys
for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

-- Build an activity and its answer key atomically. The student API never receives
-- the expected answers; this SECURITY DEFINER routine is teacher-only.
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
  if p_activity_type not in ('preparation', 'practice', 'assessment') then
    raise exception 'Invalid activity type' using errcode = '22023';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30 then
    raise exception 'Provide between 1 and 30 activity items' using errcode = '22023';
  end if;
  if not exists (select 1 from public.unit_versions where id = p_unit_version_id) then
    raise exception 'Unit version not found' using errcode = '23503';
  end if;

  insert into public.activities (unit_version_id, title, instructions, active, activity_type, due_at)
  values (p_unit_version_id, trim(p_title), coalesce(nullif(trim(p_instructions), ''), 'Responda aos itens abaixo.'), true, p_activity_type, p_due_at)
  returning id into v_activity_id;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_position := v_position + 1;
    if coalesce(v_item->>'item_type', '') not in ('vocabulary', 'sentence', 'open') then
      raise exception 'Invalid activity item type' using errcode = '22023';
    end if;
    if char_length(trim(coalesce(v_item->>'prompt', ''))) not between 1 and 2000
       or char_length(trim(coalesce(v_item->>'expected_answer', ''))) not between 1 and 4000 then
      raise exception 'Each item needs a prompt and expected answer' using errcode = '22023';
    end if;

    insert into public.activity_items (activity_id, item_type, prompt, context, position)
    values (v_activity_id, v_item->>'item_type', trim(v_item->>'prompt'), nullif(trim(v_item->>'context'), ''), v_position)
    returning id into v_item_id;

    insert into public.activity_item_keys (activity_item_id, expected_answer, notes, alternate_answers)
    values (
      v_item_id,
      trim(v_item->>'expected_answer'),
      nullif(trim(v_item->>'notes'), ''),
      case when jsonb_typeof(v_item->'alternate_answers') = 'array' then v_item->'alternate_answers' else '[]'::jsonb end
    );
  end loop;

  return v_activity_id;
end;
$$;
revoke all on function public.create_activity_with_items(uuid, text, text, text, timestamptz, jsonb) from public, anon;
grant execute on function public.create_activity_with_items(uuid, text, text, text, timestamptz, jsonb) to authenticated;

-- Create a unit together with its first immutable content version.
create or replace function public.create_unit_with_version(
  p_module_id uuid,
  p_title text,
  p_description text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_unit_id uuid;
  v_version_id uuid;
begin
  if not (select public.is_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_title is null or char_length(trim(p_title)) not between 1 and 160 then
    raise exception 'Unit title must contain 1 to 160 characters' using errcode = '22023';
  end if;
  if not exists (select 1 from public.modules where id = p_module_id) then
    raise exception 'Module not found' using errcode = '23503';
  end if;

  insert into public.units (module_id, title, position)
  values (
    p_module_id,
    trim(p_title),
    coalesce((select max(position) + 1 from public.units where module_id = p_module_id), 1)
  )
  returning id into v_unit_id;

  insert into public.unit_versions (unit_id, version_number, change_note)
  values (v_unit_id, 1, 'Versão inicial')
  returning id into v_version_id;

  update public.units set current_version_id = v_version_id where id = v_unit_id;

  if nullif(trim(p_description), '') is not null then
    insert into public.unit_sections (unit_version_id, section_type, title, body, position)
    values (v_version_id, 'lesson', 'Conteúdo da unidade',
      jsonb_build_object('content', trim(p_description)), 1);
  end if;

  return v_unit_id;
end;
$$;
revoke all on function public.create_unit_with_version(uuid, text, text) from public, anon;
grant execute on function public.create_unit_with_version(uuid, text, text) to authenticated;

-- Assign the unit's module to the class and publish the unit in one transaction.
create or replace function public.release_unit_to_class(
  p_unit_id uuid,
  p_class_id uuid
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_module_id uuid;
  v_release_id uuid;
begin
  if not (select public.is_admin()) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  select module_id into v_module_id from public.units where id = p_unit_id;
  if v_module_id is null or not exists (select 1 from public.classes where id = p_class_id) then
    raise exception 'Unit or class not found' using errcode = '23503';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_class_id::text, 0));
  insert into public.class_modules (class_id, module_id, position)
  values (
    p_class_id, v_module_id,
    coalesce((select max(position) + 1 from public.class_modules where class_id = p_class_id), 1)
  )
  on conflict (class_id, module_id) do nothing;

  insert into public.unit_releases (class_id, unit_id)
  values (p_class_id, p_unit_id)
  on conflict (class_id, unit_id) do update set released_at = now()
  returning id into v_release_id;

  return v_release_id;
end;
$$;
revoke all on function public.release_unit_to_class(uuid, uuid) from public, anon;
grant execute on function public.release_unit_to_class(uuid, uuid) to authenticated;

-- Publish a teacher-approved correction once. AI suggestions are never published.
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

  select e.student_id, a.title
    into v_recipient_id, v_activity_title
  from public.student_responses r
  join public.enrollments e on e.id = r.enrollment_id
  join public.activities a on a.id = r.activity_id
  where r.id = new.response_id;

  if v_recipient_id is not null then
    insert into public.notifications (
      recipient_id, title, body, notification_type,
      related_entity_type, related_entity_id
    )
    values (
      v_recipient_id,
      'Atividade corrigida',
      'Sua atividade "' || coalesce(v_activity_title, 'Atividade') || '" recebeu feedback do professor.',
      'activity_feedback',
      'evaluation_attempt',
      new.id
    )
    on conflict (recipient_id, related_entity_type, related_entity_id)
      where related_entity_id is not null
    do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists evaluation_published_notification on public.evaluation_attempts;
create trigger evaluation_published_notification
after insert or update of published_at on public.evaluation_attempts
for each row execute function public.notify_student_after_feedback();

-- RLS policies above remain authoritative; grants only make the intended operations
-- available through PostgREST for authenticated clients.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.courses, public.modules, public.units,
  public.unit_versions, public.unit_sections, public.learning_materials,
  public.class_modules, public.unit_releases, public.activities,
  public.activity_items, public.activity_item_keys,
  public.student_preparations, public.student_responses, public.evaluation_attempts,
  public.notifications to authenticated;
grant select, update on public.evaluation_attempts to authenticated;
grant insert on public.evaluation_attempts to authenticated;
grant select, update on public.notifications to authenticated;

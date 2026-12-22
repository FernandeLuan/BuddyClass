-- LOCAL/CI ONLY: never run against the production Supabase project.
-- The CI workflow starts a fresh ephemeral Supabase instance and provisions
-- the ci-admin identity before this fixture is allowed to execute.
-- Uses only reserved .invalid Auth identities and fixed e100... fixture IDs.
do $environment_guard$
begin
  if not exists (
    select 1 from auth.users
    where id = '00000000-0000-4000-8000-00000000c1a0'
      and email = 'ci-admin@buddyclass.invalid'
  ) then
    raise exception 'E2E fixture seeding is restricted to the ephemeral CI Supabase database.';
  end if;
end;
$environment_guard$;

begin;

do $qa$
declare
  v_admin uuid;
  v_student uuid;
begin
  select id into v_admin
  from auth.users
  where email = 'e2e-admin@buddyclass.invalid';

  select id into v_student
  from auth.users
  where email = 'e2e-student@buddyclass.invalid';

  if v_admin is null or v_student is null then
    raise exception 'Create both reserved Auth users first: e2e-admin@buddyclass.invalid and e2e-student@buddyclass.invalid.';
  end if;

  if v_admin = v_student then
    raise exception 'E2E professor and E2E student must be two distinct Auth identities.';
  end if;

  if not exists (select 1 from auth.users where id = v_admin and email_confirmed_at is not null) then
    raise exception 'Confirm the E2E professor email in Supabase Auth before seeding.';
  end if;

  if not exists (select 1 from auth.users where id = v_student and email_confirmed_at is not null) then
    raise exception 'Confirm the E2E student email in Supabase Auth before seeding.';
  end if;

  update auth.users
  set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
    || jsonb_build_object('full_name', 'E2E Professor', 'buddyclass_qa', true, 'buddyclass_qa_seed', 'mobile-e2e-v1'),
      updated_at = now()
  where id = v_admin and email = 'e2e-admin@buddyclass.invalid';

  update auth.users
  set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
    || jsonb_build_object('full_name', 'E2E Aluno', 'buddyclass_qa', true, 'buddyclass_qa_seed', 'mobile-e2e-v1'),
      updated_at = now()
  where id = v_student and email = 'e2e-student@buddyclass.invalid';

  -- Dashboard-created Auth users have invited_at = NULL, so the application's
  -- uninvited-user guard intentionally skips automatic profile creation.
  -- Provision only these two reserved E2E identities here.
  insert into public.profiles (id, full_name, email, role)
  values
    (v_admin, 'E2E Professor', 'e2e-admin@buddyclass.invalid', 'admin'),
    (v_student, 'E2E Aluno', 'e2e-student@buddyclass.invalid', 'student')
  on conflict (id) do update set
    full_name = excluded.full_name,
    email = excluded.email,
    role = excluded.role,
    updated_at = now();

  insert into public.student_profiles(profile_id, account_status, entry_date, post_class_material_url)
  values (v_student, 'active', current_date, 'https://drive.google.com/file/d/e2e-student-material')
  on conflict (profile_id) do update
    set account_status = 'active',
        entry_date = current_date,
        post_class_material_url = excluded.post_class_material_url;

  -- Keep the dedicated E2E professor out of the learner directory.
  update public.student_profiles
  set account_status = 'inactive'
  where profile_id = v_admin;
end;
$qa$;

-- One class and one active enrollment for the dedicated E2E student.
insert into public.classes(
  id, name, description, status, start_date, auxiliary_content_title, auxiliary_content_url
)
values (
  'e1000000-0000-4000-8000-000000000001',
  '[E2E] Turma E2E - Buddy Class',
  'Dados fictícios exclusivos para homologação do Buddy Class.',
  'active',
  current_date,
  'Module 1',
  'https://drive.google.com/drive/folders/e2e-class-materials'
)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  status = excluded.status,
  start_date = excluded.start_date,
  auxiliary_content_title = excluded.auxiliary_content_title,
  auxiliary_content_url = excluded.auxiliary_content_url;

insert into public.enrollments(id, class_id, student_id, status, enrolled_at, ended_at)
select
  'e1000000-0000-4000-8000-000000000002',
  'e1000000-0000-4000-8000-000000000001',
  p.id,
  'active',
  now(),
  null
from public.profiles p
where p.email = 'e2e-student@buddyclass.invalid'
on conflict (id) do update set
  class_id = excluded.class_id,
  student_id = excluded.student_id,
  status = 'active',
  ended_at = null;

-- A module linked to the E2E class, matching the active module-based activity model.
insert into public.courses(id, name, language_code)
values ('e1000000-0000-4000-8000-000000000003', '[E2E] Curso E2E - Buddy Class', 'en')
on conflict (id) do update set name = excluded.name, language_code = excluded.language_code;

insert into public.modules(id, course_id, title, position, archived_at)
values
  ('e1000000-0000-4000-8000-000000000004', 'e1000000-0000-4000-8000-000000000003', '[E2E] Módulo E2E - Apresentações', 1, null),
  ('e1000000-0000-4000-8000-000000000020', 'e1000000-0000-4000-8000-000000000003', '[E2E] Módulo bloqueado - Sem liberações', 2, null)
on conflict (id) do update set
  course_id = excluded.course_id,
  title = excluded.title,
  position = excluded.position,
  archived_at = null;

insert into public.class_modules(class_id, module_id, position)
values
  ('e1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000004', 1),
  ('e1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000020', 2)
on conflict (class_id, module_id) do update set position = excluded.position;

-- One released batch and one draft batch make visibility rules testable.
insert into public.activity_release_batches(id, class_id, module_id, batch_number, status, released_at)
values
  ('e1000000-0000-4000-8000-000000000005', 'e1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000004', 1, 'released', now()),
  ('e1000000-0000-4000-8000-000000000006', 'e1000000-0000-4000-8000-000000000001', 'e1000000-0000-4000-8000-000000000004', 2, 'draft', null)
on conflict (id) do update set
  class_id = excluded.class_id,
  module_id = excluded.module_id,
  batch_number = excluded.batch_number,
  status = excluded.status,
  released_at = excluded.released_at;

insert into public.activities(id, module_id, title, instructions, position, active, due_at)
values
  ('e1000000-0000-4000-8000-000000000007', 'e1000000-0000-4000-8000-000000000004',
   '[E2E] Atividade E2E - Apresentação pessoal',
   'Responda em inglês. Esta atividade foi criada exclusivamente para homologação.',
   1, true, current_date + 7),
  ('e1000000-0000-4000-8000-000000000008', 'e1000000-0000-4000-8000-000000000004',
   '[E2E] Atividade não liberada - Deve ficar oculta',
   'Esta atividade permanece em um lote de rascunho.',
   2, true, current_date + 14),
  ('e1000000-0000-4000-8000-000000000021', 'e1000000-0000-4000-8000-000000000020',
   '[E2E] Unidade bloqueada 1',
   'Esta unidade pertence a um módulo sem liberações.',
   1, true, current_date + 21),
  ('e1000000-0000-4000-8000-000000000022', 'e1000000-0000-4000-8000-000000000020',
   '[E2E] Unidade bloqueada 2',
   'Esta unidade pertence a um módulo sem liberações.',
   2, true, current_date + 28)
on conflict (id) do update set
  module_id = excluded.module_id,
  title = excluded.title,
  instructions = excluded.instructions,
  position = excluded.position,
  active = excluded.active,
  due_at = excluded.due_at;

insert into public.activity_items(id, activity_id, prompt, position)
values
  ('e1000000-0000-4000-8000-000000000009', 'e1000000-0000-4000-8000-000000000007',
   'What is your name and what do you enjoy doing?', 1),
  ('e1000000-0000-4000-8000-000000000010', 'e1000000-0000-4000-8000-000000000008',
   'E2E: This prompt must remain hidden until its batch is released.', 1)
on conflict (id) do update set
  activity_id = excluded.activity_id,
  prompt = excluded.prompt,
  position = excluded.position;

insert into public.activity_item_keys(activity_item_id, expected_answer, notes, alternate_answers)
values
  ('e1000000-0000-4000-8000-000000000009',
   'E2E_EXPECTED_ANSWER_MUST_NEVER_BE_VISIBLE_TO_STUDENT',
   'Gabarito reservado ao professor na homologação.',
   '[]'::jsonb),
  ('e1000000-0000-4000-8000-000000000010',
   'E2E_HIDDEN_ACTIVITY_ANSWER',
   'Gabarito de atividade não liberada.',
   '[]'::jsonb)
on conflict (activity_item_id) do update set
  expected_answer = excluded.expected_answer,
  notes = excluded.notes,
  alternate_answers = excluded.alternate_answers;

insert into public.activity_release_batch_items(batch_id, activity_id, position)
values
  ('e1000000-0000-4000-8000-000000000005', 'e1000000-0000-4000-8000-000000000007', 1),
  ('e1000000-0000-4000-8000-000000000006', 'e1000000-0000-4000-8000-000000000008', 1)
on conflict (batch_id, activity_id) do update set position = excluded.position;

-- The active model uses individual class/activity release grants. The legacy
-- batch rows above remain only to test migration/backward-compatibility paths.
insert into public.activity_releases(class_id, module_id, activity_id, released_by, released_at)
values (
  'e1000000-0000-4000-8000-000000000001',
  'e1000000-0000-4000-8000-000000000004',
  'e1000000-0000-4000-8000-000000000007',
  (select id from public.profiles where email = 'e2e-admin@buddyclass.invalid'),
  now()
)
on conflict (class_id, activity_id) do update
set module_id = excluded.module_id,
    released_by = excluded.released_by,
    released_at = excluded.released_at;

-- Upcoming and past meetings for calendar, completion and cancellation checks.
-- Seed the referenced recurrence rule explicitly; class_sessions enforces this FK.
-- Keep it on Sunday so it never overlaps the Monday/Thursday recurrences
-- created by the mobile smoke test, regardless of the CI run date.
insert into public.recurrence_rules(
  id, class_id, weekday, local_time, duration_minutes, timezone,
  starts_on, ends_on, meet_url, active
)
values (
  'e1000000-0000-4000-8000-000000000011',
  'e1000000-0000-4000-8000-000000000001',
  0,
  time '19:00',
  60,
  'America/Sao_Paulo',
  current_date,
  null,
  null,
  true
)
on conflict (id) do update set
  class_id = excluded.class_id,
  weekday = excluded.weekday,
  local_time = excluded.local_time,
  duration_minutes = excluded.duration_minutes,
  timezone = excluded.timezone,
  starts_on = excluded.starts_on,
  ends_on = excluded.ends_on,
  meet_url = excluded.meet_url,
  active = excluded.active;

with next_sunday as (
  select current_date
    + ((7 - extract(dow from current_date)::integer) % 7)
    + case when extract(dow from current_date)::integer = 0 then 7 else 0 end as session_date
),
session_rows as (
  select
    'e1000000-0000-4000-8000-000000000012'::uuid as id,
    'e1000000-0000-4000-8000-000000000001'::uuid as class_id,
    'e1000000-0000-4000-8000-000000000011'::uuid as recurrence_rule_id,
    (session_date + time '19:00') at time zone 'America/Sao_Paulo' as starts_at,
    60 as duration_minutes,
    'America/Sao_Paulo'::text as timezone,
    'scheduled'::public.session_status as status,
    null::timestamptz as completed_at
  from next_sunday
  union all
  select
    'e1000000-0000-4000-8000-000000000013'::uuid,
    'e1000000-0000-4000-8000-000000000001'::uuid,
    null::uuid,
    now() - interval '3 days',
    60,
    'America/Sao_Paulo',
    'completed'::public.session_status,
    now() - interval '2 days 23 hours'
  union all
  select
    'e1000000-0000-4000-8000-000000000014'::uuid,
    'e1000000-0000-4000-8000-000000000001'::uuid,
    null::uuid,
    now() - interval '1 day',
    60,
    'America/Sao_Paulo',
    'canceled'::public.session_status,
    null::timestamptz
)
insert into public.class_sessions(id, class_id, recurrence_rule_id, starts_at, duration_minutes, timezone, status, completed_at)
select id, class_id, recurrence_rule_id, starts_at, duration_minutes, timezone, status, completed_at
from session_rows
on conflict (id) do update set
  class_id = excluded.class_id,
  recurrence_rule_id = excluded.recurrence_rule_id,
  starts_at = excluded.starts_at,
  duration_minutes = excluded.duration_minutes,
  timezone = excluded.timezone,
  status = excluded.status,
  completed_at = excluded.completed_at;

-- Finance examples: open future, overdue, paid and canceled.
insert into public.billing_profiles(student_id, amount, currency, due_day, payment_instructions, active)
select id, 100.00, 'BRL', least(extract(day from current_date)::smallint, 28), 'Conta de teste [E2E] — não realizar pagamento real.', true
from public.profiles
where email = 'e2e-student@buddyclass.invalid'
on conflict (student_id) do update set
  amount = excluded.amount,
  currency = excluded.currency,
  due_day = excluded.due_day,
  payment_instructions = excluded.payment_instructions,
  active = excluded.active;

insert into public.billing_schedules(id, student_id, amount, currency, frequency, custom_interval_days, next_due_date, billing_day, active)
select
  'e1000000-0000-4000-8000-000000000015',
  id,
  100.00,
  'BRL',
  'monthly',
  null,
  (current_date + interval '1 month')::date,
  least(extract(day from (current_date + interval '1 month'))::smallint, 28),
  true
from public.profiles
where email = 'e2e-student@buddyclass.invalid'
on conflict (id) do update set
  student_id = excluded.student_id,
  amount = excluded.amount,
  currency = excluded.currency,
  frequency = excluded.frequency,
  custom_interval_days = excluded.custom_interval_days,
  next_due_date = excluded.next_due_date,
  billing_day = excluded.billing_day,
  active = excluded.active;

insert into public.charges(id, student_id, schedule_id, amount, currency, due_date, status)
select
  x.id,
  p.id,
  x.schedule_id,
  x.amount,
  'BRL',
  x.due_date,
  x.status::public.charge_status
from public.profiles p
cross join (values
  ('e1000000-0000-4000-8000-000000000016'::uuid, 'e1000000-0000-4000-8000-000000000015'::uuid, 100.00::numeric, current_date + 10, 'pending'),
  ('e1000000-0000-4000-8000-000000000017'::uuid, null::uuid, 100.00::numeric, current_date - 5, 'pending'),
  ('e1000000-0000-4000-8000-000000000018'::uuid, null::uuid, 100.00::numeric, current_date - 15, 'paid'),
  ('e1000000-0000-4000-8000-000000000019'::uuid, null::uuid, 100.00::numeric, current_date - 25, 'canceled')
) as x(id, schedule_id, amount, due_date, status)
where p.email = 'e2e-student@buddyclass.invalid'
on conflict (id) do update set
  student_id = excluded.student_id,
  schedule_id = excluded.schedule_id,
  amount = excluded.amount,
  currency = excluded.currency,
  due_date = excluded.due_date,
  status = excluded.status;

insert into public.payment_records(charge_id, amount, confirmed_by, paid_at, note)
select
  'e1000000-0000-4000-8000-000000000018',
  100.00,
  p.id,
  now() - interval '14 days',
  '[E2E] Pagamento fictício — não representa transação real.'
from public.profiles p
where p.email = 'e2e-admin@buddyclass.invalid'
on conflict (charge_id) do update set
  amount = excluded.amount,
  confirmed_by = excluded.confirmed_by,
  paid_at = excluded.paid_at,
  note = excluded.note;

commit;

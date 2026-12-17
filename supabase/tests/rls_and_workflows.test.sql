create extension if not exists pgtap with schema extensions;

begin;
select extensions.no_plan();

-- Deterministic, transaction-scoped fixtures. auth.users triggers create the
-- corresponding profiles and student_profiles records.
insert into auth.users (id, email, invited_at) values
  ('00000000-0000-0000-0000-000000000001', 'admin@buddy.test', now()),
  ('00000000-0000-0000-0000-000000000002', 'student-a@buddy.test', now()),
  ('00000000-0000-0000-0000-000000000003', 'student-b@buddy.test', now()),
  ('00000000-0000-0000-0000-000000000004', 'inactive@buddy.test', now()),
  ('00000000-0000-0000-0000-000000000005', 'uninvited@buddy.test', null);

update public.profiles
set role = 'admin'
where id = '00000000-0000-0000-0000-000000000001';

update public.student_profiles
set account_status = 'active'
where profile_id in (
  '00000000-0000-0000-0000-000000000002',
  '00000000-0000-0000-0000-000000000003'
);

update public.student_profiles
set account_status = 'inactive'
where profile_id = '00000000-0000-0000-0000-000000000004';

insert into public.classes (id, name, status) values
  ('00000000-0000-0000-0000-000000001001', 'Integration Class A', 'active'),
  ('00000000-0000-0000-0000-000000001002', 'Integration Class B', 'active');

insert into public.enrollments (id, class_id, student_id, status) values
  ('00000000-0000-0000-0000-000000004001',
   '00000000-0000-0000-0000-000000001001',
   '00000000-0000-0000-0000-000000000002', 'active'),
  ('00000000-0000-0000-0000-000000004002',
   '00000000-0000-0000-0000-000000001002',
   '00000000-0000-0000-0000-000000000003', 'active'),
  ('00000000-0000-0000-0000-000000004003',
   '00000000-0000-0000-0000-000000001001',
   '00000000-0000-0000-0000-000000000004', 'active');

insert into public.courses (id, name)
values ('00000000-0000-0000-0000-000000002001', 'Integration Course');

insert into public.modules (id, course_id, title, position) values
  (
    '00000000-0000-0000-0000-000000003001',
    '00000000-0000-0000-0000-000000002001',
    'Integration Module',
    1
  ),
  (
    '00000000-0000-0000-0000-000000003002',
    '00000000-0000-0000-0000-000000002001',
    'Unassigned Integration Module',
    2
  );

insert into public.class_modules (class_id, module_id, position) values
  ('00000000-0000-0000-0000-000000001001',
   '00000000-0000-0000-0000-000000003001', 1),
  ('00000000-0000-0000-0000-000000001002',
   '00000000-0000-0000-0000-000000003001', 1);

insert into public.activities (id, module_id, title, instructions, position, active) values
  ('00000000-0000-0000-0000-000000005001',
   '00000000-0000-0000-0000-000000003001', 'Activity A1', 'Answer in English.', 1, false),
  ('00000000-0000-0000-0000-000000005002',
   '00000000-0000-0000-0000-000000003001', 'Activity A2', 'Answer in English.', 2, false),
  ('00000000-0000-0000-0000-000000005003',
   '00000000-0000-0000-0000-000000003001', 'Activity B1', 'Answer in English.', 3, false);

insert into public.activity_items (id, activity_id, prompt, context, position) values
  ('00000000-0000-0000-0000-000000006001',
   '00000000-0000-0000-0000-000000005001', 'Translate: good morning', null, 1),
  ('00000000-0000-0000-0000-000000006004',
   '00000000-0000-0000-0000-000000005001', 'Translate: good afternoon', null, 2),
  ('00000000-0000-0000-0000-000000006002',
   '00000000-0000-0000-0000-000000005002', 'Translate: good evening', null, 1),
  ('00000000-0000-0000-0000-000000006003',
   '00000000-0000-0000-0000-000000005003', 'Translate: good night', null, 1);

insert into public.activity_item_keys (activity_item_id, expected_answer) values
  ('00000000-0000-0000-0000-000000006001', 'bom dia'),
  ('00000000-0000-0000-0000-000000006004', 'boa tarde'),
  ('00000000-0000-0000-0000-000000006002', 'boa noite'),
  ('00000000-0000-0000-0000-000000006003', 'boa noite');

insert into public.activity_release_batches
  (id, class_id, module_id, batch_number, status) values
  ('00000000-0000-0000-0000-000000007001',
   '00000000-0000-0000-0000-000000001001',
   '00000000-0000-0000-0000-000000003001', 1, 'draft'),
  ('00000000-0000-0000-0000-000000007002',
   '00000000-0000-0000-0000-000000001001',
   '00000000-0000-0000-0000-000000003001', 2, 'draft'),
  ('00000000-0000-0000-0000-000000007003',
   '00000000-0000-0000-0000-000000001002',
   '00000000-0000-0000-0000-000000003001', 1, 'draft');

insert into public.activity_release_batch_items (batch_id, activity_id, position) values
  ('00000000-0000-0000-0000-000000007001',
   '00000000-0000-0000-0000-000000005001', 1),
  ('00000000-0000-0000-0000-000000007002',
   '00000000-0000-0000-0000-000000005002', 1),
  ('00000000-0000-0000-0000-000000007003',
   '00000000-0000-0000-0000-000000005003', 1);

insert into public.charges (id, student_id, amount, currency, due_date, status) values
  ('00000000-0000-0000-0000-000000008001',
   '00000000-0000-0000-0000-000000000002', 120.00, 'BRL', '2027-01-10', 'pending'),
  ('00000000-0000-0000-0000-000000008002',
   '00000000-0000-0000-0000-000000000003', 150.00, 'BRL', '2027-01-10', 'pending');

insert into public.payment_settings (id, recipient_name, pix_key, pix_key_type)
values (1, 'Buddy Class Test', 'integration-test-key', 'random')
on conflict (id) do update set
  recipient_name = excluded.recipient_name,
  pix_key = excluded.pix_key,
  pix_key_type = excluded.pix_key_type;

-- Administrator permissions and the teacher-side catalog.
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

with schedule_start as (
  select (
    current_date
    + ((1 - extract(dow from current_date)::integer + 7) % 7)
    + case when extract(dow from current_date)::integer = 1 then 7 else 0 end
    + 35
  )::date as value
)
select set_config('test.class_schedule_start_date', value::text, true)
from schedule_start;

select set_config(
  'test.class_schedule_end_date',
  (current_setting('test.class_schedule_start_date')::date + 9)::text,
  true
);

select extensions.is(public.is_admin(), true, 'Admin identity is resolved from the authenticated profile');

select extensions.lives_ok(
  $class_schedule_test$select * from public.create_class_weekly_schedule(
    '00000000-0000-0000-0000-000000001001',
    array[1,3]::smallint[],
    '18:00'::time,
    60,
    current_setting('test.class_schedule_start_date')::date,
    current_setting('test.class_schedule_end_date')::date,
    null
  )$class_schedule_test$,
  'Admin can create a weekly schedule for multiple weekdays in one operation'
);
select extensions.is(
  (select count(*)::integer from public.recurrence_rules where class_id='00000000-0000-0000-0000-000000001001' and active),
  2,
  'A multi-day schedule creates one active recurrence rule for each selected weekday'
);
select extensions.is(
  (select count(*)::integer from public.class_sessions where class_id='00000000-0000-0000-0000-000000001001' and status='scheduled'),
  4,
  'A Monday and Wednesday schedule generates all four dates in the selected term'
);
select extensions.throws_ok(
  $class_schedule_duplicate$select * from public.create_class_weekly_schedule(
    '00000000-0000-0000-0000-000000001001',
    array[1]::smallint[],
    '18:30'::time,
    60,
    current_setting('test.class_schedule_start_date')::date,
    current_setting('test.class_schedule_end_date')::date,
    null
  )$class_schedule_duplicate$,
  '23505',
  'Já existe uma aula recorrente sobreposta neste dia e neste horário para a turma.',
  'The schedule RPC rejects time overlaps on the same weekday'
);
select extensions.is(
  (select count(*)::integer from public.activities),
  3,
  'Admin can read the complete module activity catalog'
);
select extensions.lives_ok(
  $activity_test$select public.create_module_activity_with_questions(
    '00000000-0000-0000-0000-000000003001',
    'Created through the teacher RPC',
    'Complete the questions.',
    null,
    '[{"prompt":"How are you?","expected_answer":"Como vai?"}]'::jsonb
  )$activity_test$,
  'Admin can create an activity and its answer key through the teacher RPC'
);
select extensions.lives_ok(
  $typed_activity_test$select public.create_module_activity_with_questions(
    '00000000-0000-0000-0000-000000003001',
    'Question answer types integration test',
    'Complete each question using the indicated format.',
    null,
    jsonb_build_array(
      jsonb_build_object(
        'prompt','I drink a cup of coffee.',
        'context','Translate into Portuguese.',
        'answer_type','written',
        'expected_answer','Eu bebo uma xícara de café.'
      ),
      jsonb_build_object(
        'prompt','Coffee',
        'context','Choose: Food or Drink',
        'answer_type','multiple_choice',
        'answer_options',jsonb_build_object('choices',jsonb_build_array('Food','Drink')),
        'expected_answer','Drink'
      ),
      jsonb_build_object(
        'prompt','I drink a cup of _____.',
        'context','Complete the sentence.',
        'answer_type','fill_blank',
        'expected_answer','coffee'
      ),
      jsonb_build_object(
        'prompt','Coffee and Bread',
        'context','Match each item to its category.',
        'answer_type','matching',
        'answer_options',jsonb_build_object(
          'left_items',jsonb_build_array('Coffee','Bread'),
          'right_items',jsonb_build_array('Food','Drink')
        ),
        'expected_answer',jsonb_build_object('Coffee','Drink','Bread','Food')::text
      )
    )
  )$typed_activity_test$,
  'Admin can create written, fill-blank, multiple-choice and matching questions with guidance'
);
select extensions.is(
  (select count(*)::integer
   from public.activity_items i
   join public.activities a on a.id=i.activity_id
   where a.title='Question answer types integration test'),
  4,
  'All four answer formats are saved'
);
select extensions.is(
  (select count(*)::integer
   from public.activity_items
   where answer_type='multiple_choice'
     and answer_options->'choices'='["Food","Drink"]'::jsonb),
  1,
  'Multiple-choice options are stored in the activity item'
);
select extensions.is(
  (select count(*)::integer
   from public.activity_items
   where answer_type='matching'
     and context='Match each item to its category.'),
  1,
  'Matching question guidance and answer type are stored'
);
select extensions.lives_ok(
  $typed_activity_update_test$select public.update_module_activity_with_questions(
    (select id from public.activities where title='Question answer types integration test'),
    'Question answer types integration test updated',
    'Updated guidance for the test activity.',
    null,
    jsonb_build_array(
      jsonb_build_object(
        'prompt','I drink a cup of coffee.',
        'context','Translate into Portuguese.',
        'answer_type','written',
        'expected_answer','Eu bebo uma xícara de café.'
      ),
      jsonb_build_object(
        'prompt','Coffee',
        'context','Choose: Food or Drink',
        'answer_type','multiple_choice',
        'answer_options',jsonb_build_object('choices',jsonb_build_array('Food','Drink')),
        'expected_answer','Drink'
      ),
      jsonb_build_object(
        'prompt','I drink a cup of _____.',
        'context','Complete the sentence.',
        'answer_type','fill_blank',
        'expected_answer','coffee'
      ),
      jsonb_build_object(
        'prompt','Coffee and Bread',
        'context','Match each item to its category.',
        'answer_type','matching',
        'answer_options',jsonb_build_object(
          'left_items',jsonb_build_array('Coffee','Bread'),
          'right_items',jsonb_build_array('Food','Drink')
        ),
        'expected_answer',jsonb_build_object('Coffee','Drink','Bread','Food')::text
      )
    )
  )$typed_activity_update_test$,
  'Admin can edit an unreleased activity while preserving answer type configuration'
);
select extensions.is(
  (select count(*)::integer
   from public.activity_items i
   join public.activities a on a.id=i.activity_id
   where a.title='Question answer types integration test updated'
     and i.answer_type='matching'
     and i.answer_options->'left_items'='["Coffee","Bread"]'::jsonb),
  1,
  'Editing preserves matching column definitions'
);

-- Recurring charges: one initial charge plus automatically generated future charges.
select extensions.is(
  public.next_billing_due_date(date '2027-01-31', 'monthly'::public.billing_frequency, null),
  date '2027-02-28',
  'Monthly recurrence preserves end-of-month dates in non-leap years'
);
select extensions.is(
  public.next_billing_due_date(date '2027-02-28', 'monthly'::public.billing_frequency, null, 31::smallint),
  date '2027-03-31',
  'Monthly recurrence restores the original billing day after a short month'
);
select extensions.is(
  public.next_billing_due_date(date '2028-01-31', 'monthly'::public.billing_frequency, null),
  date '2028-02-29',
  'Monthly recurrence respects leap years'
);
select extensions.is(
  public.next_billing_due_date(date '2027-01-01', 'weekly'::public.billing_frequency, null),
  date '2027-01-08',
  'Weekly recurrence advances by seven days'
);
select extensions.is(
  public.next_billing_due_date(date '2027-01-01', 'biweekly'::public.billing_frequency, null),
  date '2027-01-15',
  'Biweekly recurrence advances by fourteen days'
);
select extensions.is(
  public.next_billing_due_date(date '2027-01-01', 'custom'::public.billing_frequency, 30),
  date '2027-01-31',
  'Custom recurrence respects its configured day interval'
);

select set_config(
  'test.recurring_due_date',
  least(
    current_date + 1,
    (date_trunc('month', current_date) + interval '1 month - 1 day')::date
  )::text,
  true
);
select set_config(
  'test.recurring_charge_id',
  public.create_charge_with_recurrence(
    '00000000-0000-0000-0000-000000000003',
    180.00,
    (current_date - interval '1 month')::date,
    'monthly',
    null
  )::text,
  true
);
select extensions.is(
  (select count(*)::integer
   from public.charges
   where id = current_setting('test.recurring_charge_id')::uuid
     and schedule_id is not null),
  1,
  'Admin creates the initial charge linked to a recurring schedule'
);
select extensions.is(
  (select frequency::text from public.billing_schedules
   where id = (
     select schedule_id from public.charges
     where id = current_setting('test.recurring_charge_id')::uuid
   )),
  'monthly',
  'Recurring schedule stores the selected frequency'
);

-- The daily generator materializes a charge for a date later in the current
-- month, rather than waiting for the exact due date. Run it as the database owner.
reset role;
update public.billing_schedules
set next_due_date = current_setting('test.recurring_due_date')::date
where id = (
  select schedule_id from public.charges
  where id = current_setting('test.recurring_charge_id')::uuid
);
select extensions.is(
  public.generate_due_billing_charges(),
  1,
  'Recurring generator materializes a current-month charge before its due date'
);
select extensions.is(
  (select count(*)::integer
   from public.charges
   where schedule_id = (
     select schedule_id from public.charges
     where id = current_setting('test.recurring_charge_id')::uuid
   )),
  2,
  'Recurring schedule keeps the initial charge and adds one current-month charge'
);
select extensions.is(
  (select next_due_date
   from public.billing_schedules
   where id = (
     select schedule_id from public.charges
     where id = current_setting('test.recurring_charge_id')::uuid
   )),
  public.next_billing_due_date(
    current_setting('test.recurring_due_date')::date,
    'monthly'::public.billing_frequency,
    null,
    (select billing_day from public.billing_schedules
     where id = (
       select schedule_id from public.charges
       where id = current_setting('test.recurring_charge_id')::uuid
     ))
  ),
  'Recurring schedule advances to the next billing month after materialization'
);
select extensions.is(
  public.generate_due_billing_charges(),
  0,
  'Running the monthly generator again does not create a duplicate installment'
);
select extensions.is(
  (select count(*)::integer
   from public.charges
   where schedule_id = (
     select schedule_id from public.charges
     where id = current_setting('test.recurring_charge_id')::uuid
   )),
  2,
  'Repeated generator runs leave the recurring charge count unchanged'
);
select extensions.is(
  (select count(*)::integer
   from public.notifications
   where recipient_id = '00000000-0000-0000-0000-000000000003'
     and notification_type = 'payment_charge_created'
     and related_entity_type = 'charge'
     and related_entity_id in (
       select id from public.charges
       where schedule_id = (
         select schedule_id from public.charges
         where id = current_setting('test.recurring_charge_id')::uuid
       )
     )),
  2,
  'Each persisted recurring charge triggers exactly one student notification'
);


-- Student A is active, but must not see any activity before its batch is released.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);

-- Calendar subscriptions are private, bearer-token URLs that can be revoked.
select set_config(
  'test.calendar_feed_token_id',
  token_id::text,
  true
)
from public.create_calendar_feed_token();
select extensions.ok(
  current_setting('test.calendar_feed_token_id') ~ '^[0-9a-f-]{36}

select extensions.is(
  (select count(*)::integer from public.class_sessions where class_id='00000000-0000-0000-0000-000000001001'),
  4,
  'An enrolled student can read the scheduled sessions for their own class'
);
select extensions.is(
  (select count(*)::integer from public.recurrence_rules where class_id='00000000-0000-0000-0000-000000001001'),
  0,
  'Students cannot read teacher-managed recurrence rules'
);
select extensions.throws_ok(
  $class_schedule_student_auth$select * from public.create_class_weekly_schedule(
    '00000000-0000-0000-0000-000000001001',
    array[5]::smallint[],
    '17:00'::time,
    60,
    '2027-01-01'::date,
    '2027-01-31'::date,
    null
  )$class_schedule_student_auth$,
  '42501',
  'Somente o administrador pode configurar horários de turma.',
  'Student cannot create recurring class schedules'
);
select extensions.throws_ok(
  $$select public.cancel_class_recurrence((select id from public.recurrence_rules where class_id='00000000-0000-0000-0000-000000001001' limit 1))$$,
  '42501',
  'Somente o administrador pode remover horários de turma.',
  'Student cannot cancel a class recurrence'
);
select extensions.is(
  (select count(*)::integer from public.modules where id = '00000000-0000-0000-0000-000000003001'),
  1,
  'Active student can read module metadata assigned to their class before any activity is released'
);
select extensions.is(
  (select count(*)::integer from public.modules where id = '00000000-0000-0000-0000-000000003002'),
  0,
  'Active student cannot read a module that is not assigned to their class'
);
select extensions.is(
  (select count(*)::integer from public.activities),
  0,
  'Student cannot see draft activities'
);
select extensions.is(
  (select count(*)::integer from public.activity_item_keys),
  0,
  'Student cannot read teacher answer keys'
);
select extensions.throws_ok(
  $$select public.create_module_activity_with_questions(
    '00000000-0000-0000-0000-000000003001',
    'Unauthorized activity',
    'Must be rejected.',
    null,
    '[{"prompt":"Question","expected_answer":"Answer"}]'::jsonb
  )$$,
  '42501',
  'Admin access required',
  'Student cannot create teacher activities'
);
select extensions.throws_ok(
  $module_batch_auth_test$select public.create_module_activity_batch(
    '00000000-0000-0000-0000-000000001001',
    '00000000-0000-0000-0000-000000003001',
    array['00000000-0000-0000-0000-000000005001'::uuid]
  )$module_batch_auth_test$,
  '42501',
  'Admin access required',
  'Student cannot assemble release batches'
);
select extensions.throws_ok(
  $recurrence_auth_test$select public.create_charge_with_recurrence(
    '00000000-0000-0000-0000-000000000002',
    50.00,
    current_date,
    'monthly',
    null
  )$recurrence_auth_test$,
  '42501',
  'Somente o administrador pode registrar cobranças.',
  'Student cannot create recurring charges'
);
select extensions.throws_ok(
  $$insert into public.enrollments (class_id, student_id, status)
    values (
      '00000000-0000-0000-0000-000000001002',
      '00000000-0000-0000-0000-000000000002',
      'active'
    )$$,
  '42501',
  null,
  'Student cannot enroll an account into another class'
);

-- The second batch cannot bypass the first. Only batch one is released.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

select extensions.is(
  public.cancel_class_recurrence((
    select id from public.recurrence_rules
    where class_id='00000000-0000-0000-0000-000000001001' and weekday=1
  )),
  2,
  'Admin can cancel the future dates belonging to one weekday recurrence'
);
select extensions.is(
  (select count(*)::integer from public.class_sessions
   where class_id='00000000-0000-0000-0000-000000001001' and status='canceled'),
  2,
  'Removing one recurrence cancels only its future scheduled occurrences'
);
select extensions.is(
  (select count(*)::integer from public.class_sessions
   where class_id='00000000-0000-0000-0000-000000001001' and status='scheduled'),
  2,
  'Other weekdays in the same class remain scheduled'
);

select extensions.throws_ok(
  $$select public.release_activity_batch('00000000-0000-0000-0000-000000007002')$$,
  '22023',
  'Release the earlier activity batch first',
  'A later module batch cannot be released before the earlier batch'
);
select extensions.lives_ok(
  $$select public.release_activity_batch('00000000-0000-0000-0000-000000007001')$$,
  'Admin can release the first activity batch'
);

-- The student is notified when the batch is actually released, not while it is a draft.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.notifications
   where recipient_id='00000000-0000-0000-0000-000000000002'
     and notification_type='activity_released'
     and related_entity_type='activity'
     and related_entity_id='00000000-0000-0000-0000-000000005001'),
  1,
  'Releasing a class batch creates one notification for its enrolled student'
);

-- Student A sees the released activity in their own class, not the other class.
select extensions.is(
  (select count(*)::integer from public.activities),
  1,
  'Student A sees exactly the activity released to Class A'
);
select extensions.is(
  (select count(*)::integer from public.activities where id = '00000000-0000-0000-0000-000000005001'),
  1,
  'Student A can read their released activity'
);
select extensions.is(
  (select count(*)::integer from public.activity_items
   where activity_id = '00000000-0000-0000-0000-000000005001'),
  2,
  'Student A can read prompts belonging to a released activity'
);
select extensions.ok(
  (select count(*)::integer from public.get_student_module_activity_preview()) >= 3,
  'Student A can preview every activity position in the assigned module'
);
select extensions.is(
  (select count(*)::integer from public.get_student_module_activity_preview()
   where is_released and activity_title is not null and activity_id is not null),
  1,
  'Student A receives activity metadata only for the individually released activity'
);
select extensions.ok(
  (select count(*)::integer from public.get_student_module_activity_preview()
   where not is_released and activity_title is null and activity_id is null) >= 2,
  'Unreleased activities expose their positions but not their titles or IDs'
);
select extensions.is(
  (select count(*)::integer from public.activity_release_batches),
  1,
  'Student A can read only their released class batch'
);
select extensions.is(
  (select count(*)::integer from public.activity_item_keys),
  0,
  'Student A still cannot read answer keys after release'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.class_sessions),
  0,
  'A student enrolled in another class cannot see this class schedule'
);
select extensions.is(
  (select count(*)::integer from public.activities),
  0,
  'Student B cannot see Class A releases'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000004', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.activities),
  0,
  'An inactive student profile cannot read released activities'
);
select extensions.is(
  (select count(*)::integer from public.get_student_module_activity_preview()),
  0,
  'An inactive student profile cannot access activity previews'
);
select extensions.is(
  (select count(*)::integer from public.modules),
  0,
  'An inactive student profile cannot read assigned module metadata'
);
select extensions.is(
  (select count(*)::integer from public.payment_settings),
  0,
  'An inactive student profile cannot read payment instructions'
);

-- An Auth identity created without an administrator invitation must not receive
-- a Buddy Class profile or gain access to student-facing content.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000005', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000005","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.profiles where id = '00000000-0000-0000-0000-000000000005'),
  0,
  'An uninvited Auth identity does not receive a Buddy Class profile'
);
select extensions.is(
  (select count(*)::integer from public.student_profiles where profile_id = '00000000-0000-0000-0000-000000000005'),
  0,
  'An uninvited Auth identity does not receive a student profile'
);
select extensions.is(
  (select count(*)::integer from public.modules),
  0,
  'An uninvited Auth identity cannot read module metadata'
);
select extensions.is(
  (select count(*)::integer from public.activities),
  0,
  'An uninvited Auth identity cannot read student activities'
);

-- Responses: class ownership, teacher review between attempts, and a hard cap of three.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select extensions.throws_ok(
  $$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004001',
    '00000000-0000-0000-0000-000000005001',
    '{"answer":"good morning"}'
  )$$,
  '42501',
  'Activity is not available for this active enrollment',
  'Student B cannot submit to Student A enrollment'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.throws_ok(
  $$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004001',
    '00000000-0000-0000-0000-000000005001',
    'not-json'
  )$$,
  '22023',
  'Responses must be sent as a JSON object keyed by question id',
  'Student responses must be valid JSON objects'
);
select extensions.throws_ok(
  $$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004001',
    '00000000-0000-0000-0000-000000005001',
    '{"00000000-0000-0000-0000-000000006001":"good morning","wrong-question-id":"good afternoon"}'
  )$$,
  '22023',
  'A submitted question is not part of the current attempt',
  'Student cannot submit answers for question IDs outside the attempt'
);
select extensions.throws_ok(
  $$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004001',
    '00000000-0000-0000-0000-000000005001',
    '{"00000000-0000-0000-0000-000000006001":123,"00000000-0000-0000-0000-000000006004":"good afternoon"}'
  )$$,
  '22023',
  'Text answers must be strings',
  'Student answer values must use supported string or matching-object shapes'
);
select extensions.lives_ok(
  $$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004001',
    '00000000-0000-0000-0000-000000005001',
    '{"00000000-0000-0000-0000-000000006001":"good morning","00000000-0000-0000-0000-000000006004":"good afternoon"}'
  )$$,
  'Student A can submit all questions in their first activity attempt'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.notifications
   where recipient_id='00000000-0000-0000-0000-000000000001'
     and notification_type='student_response'
     and related_entity_type='student_response'
     and related_entity_id=(select id from public.student_responses
       where enrollment_id='00000000-0000-0000-0000-000000004001'
         and activity_id='00000000-0000-0000-0000-000000005001'
         and attempt_number=1)),
  1,
  'Student submission creates one actionable notification for the administrator'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.throws_ok(
  $$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004001',
    '00000000-0000-0000-0000-000000005001',
    '{"answer":"another answer"}'
  )$$,
  '42501',
  'The previous attempt must be evaluated by the teacher before retrying',
  'Student cannot retry before a published teacher evaluation'
);
select extensions.throws_ok(
  $$insert into public.evaluation_attempts
    (response_id, result, feedback, evaluator, created_by, published_at)
    select id, 'correct', 'Unauthorized', 'teacher',
      '00000000-0000-0000-0000-000000000002', now()
    from public.student_responses
    where enrollment_id = '00000000-0000-0000-0000-000000004001'
      and activity_id = '00000000-0000-0000-0000-000000005001'
      and attempt_number = 1$$,
  '42501',
  null,
  'Student cannot publish teacher evaluations'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.lives_ok(
  $$insert into public.evaluation_attempts
    (response_id, result, feedback, evaluator, created_by, published_at)
    select id, 'almost', 'Teacher feedback 1', 'teacher',
      '00000000-0000-0000-0000-000000000001', now()
    from public.student_responses
    where enrollment_id = '00000000-0000-0000-0000-000000004001'
      and activity_id = '00000000-0000-0000-0000-000000005001'
      and attempt_number = 1$$,
  'Teacher can publish feedback for the student response'
);
select extensions.is(
  (select count(*)::integer from public.notifications
   where recipient_id = '00000000-0000-0000-0000-000000000002'
     and notification_type = 'activity_feedback'),
  1,
  'Publishing teacher feedback creates exactly one student notification'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.lives_ok(
  $$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004001',
    '00000000-0000-0000-0000-000000005001',
    '{"00000000-0000-0000-0000-000000006001":"good morning again","00000000-0000-0000-0000-000000006004":"good afternoon"}'
  )$$,
  'Student can retry all questions after a legacy correction without item-level feedback'
);
select extensions.is(
  (select max(attempt_number)::integer from public.student_responses
   where enrollment_id = '00000000-0000-0000-0000-000000004001'
     and activity_id = '00000000-0000-0000-0000-000000005001'),
  2,
  'The retry is recorded as attempt two'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.lives_ok(
  $$select public.publish_teacher_evaluation(
    (select id from public.student_responses
     where enrollment_id='00000000-0000-0000-0000-000000004001'
       and activity_id='00000000-0000-0000-0000-000000005001'
       and attempt_number=2),
    'Revise somente a tradução de good afternoon.',
    jsonb_build_array(
      jsonb_build_object('activity_item_id','00000000-0000-0000-0000-000000006001','result','correct','feedback','Muito bem.'),
      jsonb_build_object('activity_item_id','00000000-0000-0000-0000-000000006004','result','needs_revision','feedback','Confira a tradução de afternoon.')
    )
  )$$,
  'Teacher can publish a distinct result and comment for each question on attempt two'
);
select extensions.is(
  (select count(*)::integer
   from public.activity_evaluation_item_feedback f
   join public.evaluation_attempts ea on ea.id=f.evaluation_attempt_id
   where ea.response_id=(select id from public.student_responses
     where enrollment_id='00000000-0000-0000-0000-000000004001'
       and activity_id='00000000-0000-0000-0000-000000005001'
       and attempt_number=2)),
  2,
  'Question-level evaluation stores a result for every activity item'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.lives_ok(
  $$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004001',
    '00000000-0000-0000-0000-000000005001',
    '{"00000000-0000-0000-0000-000000006004":"good afternoon"}'
  )$$,
  'Student can retry only the question marked for revision'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.lives_ok(
  $$select public.publish_teacher_evaluation(
    (select id from public.student_responses
     where enrollment_id='00000000-0000-0000-0000-000000004001'
       and activity_id='00000000-0000-0000-0000-000000005001'
       and attempt_number=3),
    '',
    jsonb_build_array(
      jsonb_build_object('activity_item_id','00000000-0000-0000-0000-000000006001','result','correct','feedback','Resposta mantida.'),
      jsonb_build_object('activity_item_id','00000000-0000-0000-0000-000000006004','result','correct','feedback','Agora está correto.')
    )
  )$$,
  'Teacher can publish the final question-level correction on attempt three'
);
select extensions.is(
  (select count(*)::integer
   from public.activity_evaluation_item_feedback f
   join public.evaluation_attempts ea on ea.id=f.evaluation_attempt_id
   where ea.response_id=(select id from public.student_responses
     where enrollment_id='00000000-0000-0000-0000-000000004001'
       and activity_id='00000000-0000-0000-0000-000000005001'
       and attempt_number=3)
     and f.result='correct'),
  2,
  'Previously approved questions remain correct while the reviewed answer is updated'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.throws_ok(
  $$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004001',
    '00000000-0000-0000-0000-000000005001',
    '{"answer":"fourth attempt"}'
  )$$,
  '22023',
  'Maximum of three attempts reached',
  'The response workflow enforces a maximum of three attempts'
);
select extensions.is(
  (select count(*)::integer from public.student_responses),
  3,
  'Only three student attempts were persisted'
);

-- Release the remaining batches and verify class-level isolation in both directions.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.lives_ok(
  $$select public.release_activity_batch('00000000-0000-0000-0000-000000007002')$$,
  'Admin can release the second Class A batch after the first'
);
select extensions.lives_ok(
  $release_activity_test$select public.release_activities_to_class(
    '00000000-0000-0000-0000-000000001002',
    '00000000-0000-0000-0000-000000003001',
    array['00000000-0000-0000-0000-000000005003'::uuid]
  )$release_activity_test$,
  'Admin can release a single selected activity directly to Class B'
);
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.throws_ok(
  $edit_released_activity_test$select public.update_module_activity_with_questions(
    '00000000-0000-0000-0000-000000005003',
    'Attempted edit after individual release',
    'This edit must be rejected.',
    null,
    '[{"prompt":"Question after release","answer_type":"written","expected_answer":"Cannot change"}]'::jsonb
  )$edit_released_activity_test$,
  '22023',
  'Esta atividade já foi liberada ou respondida. Para preservar o histórico, não é possível editar seu conteúdo.',
  'Admin cannot edit an activity after its individual class release'
);

select extensions.lives_ok(
  $legacy_release_batch_test$select public.release_activity_batch('00000000-0000-0000-0000-000000007003')$legacy_release_batch_test$,
  'Admin can release the first Class B batch'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.activities),
  2,
  'Student A sees both activities released to Class A'
);
select extensions.is(
  (select count(*)::integer from public.activities where id = '00000000-0000-0000-0000-000000005003'),
  0,
  'Student A cannot read the Class B activity'
);
select extensions.is(
  (select count(*)::integer from public.evaluation_attempts),
  3,
  'Student A can read only their own published evaluations'
);
select extensions.is(
  (select count(*)::integer from public.student_responses),
  3,
  'Student A can read only their own responses'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.activities),
  1,
  'Student B sees only the activity released to Class B'
);
select extensions.is(
  (select count(*)::integer from public.activity_release_batches),
  1,
  'Student B cannot read Class A release batches'
);

-- Finance: own-record reads, active-student payment instructions and admin-only writes.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.charges),
  1,
  'Student A can read only their own charge'
);
select extensions.is(
  (select count(*)::integer from public.payment_settings),
  1,
  'Active student can read the shared payment instructions'
);
select extensions.throws_ok(
  $$select public.confirm_charge_payment(
    '00000000-0000-0000-0000-000000008002',
    'unauthorized payment'
  )$$,
  'P0001',
  'Somente o administrador pode confirmar pagamentos.',
  'Student cannot confirm a charge'
);
select extensions.throws_ok(
  $$select public.cancel_charge('00000000-0000-0000-0000-000000008002')$$,
  'P0001',
  'Somente o administrador pode cancelar cobranças.',
  'Student cannot cancel a charge'
);
select extensions.lives_ok(
  $$update public.charges set status = 'paid'
    where id = '00000000-0000-0000-0000-000000008002'$$,
  'Student update against another student charge is filtered by RLS'
);
select extensions.lives_ok(
  $$update public.payment_settings set pix_key = 'student-write'
    where id = 1$$,
  'Student update against shared payment settings is filtered by RLS'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.is(
  (select status::text from public.charges
   where id = '00000000-0000-0000-0000-000000008002'),
  'pending',
  'Student update did not change another student charge'
);
select extensions.is(
  (select pix_key from public.payment_settings where id = 1),
  'integration-test-key',
  'Student update did not change payment settings'
);
select extensions.lives_ok(
  $$select public.confirm_charge_payment(
    '00000000-0000-0000-0000-000000008001',
    'Confirmed by integration test'
  )$$,
  'Admin can confirm an open charge'
);
select extensions.is(
  (select status::text from public.charges
   where id = '00000000-0000-0000-0000-000000008001'),
  'paid',
  'Charge status changes to paid after confirmation'
);
select extensions.is(
  (select count(*)::integer from public.payment_records
   where charge_id = '00000000-0000-0000-0000-000000008001'),
  1,
  'Payment confirmation creates exactly one payment record'
);
select extensions.lives_ok(
  $$select public.cancel_charge('00000000-0000-0000-0000-000000008002')$$,
  'Admin can cancel a pending charge'
);
select extensions.is(
  (select status::text from public.charges
   where id = '00000000-0000-0000-0000-000000008002'),
  'canceled',
  'Canceled charge is persisted as canceled'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.payment_records),
  1,
  'Student A can read their own payment record'

);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.payment_records),
  0,
  'Student B cannot read Student A payment records'
);


-- Direct API submissions must match each question's configured answer type and options.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.lives_ok(
  $typed_answer_validation$select public.release_activities_to_class(
    '00000000-0000-0000-0000-000000001002',
    '00000000-0000-0000-0000-000000003001',
    array[(select id from public.activities where title='Question answer types integration test updated')::uuid]
  )$typed_answer_validation$,
  'Admin can individually release the typed activity to Class B'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}', true);

select extensions.throws_ok(
  $typed_answer_validation$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004002',
    (select id from public.activities where title='Question answer types integration test updated'),
    (jsonb_build_object(
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of coffee.'), 'Eu bebo uma xícara de café.',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee'), jsonb_build_object('choice','Drink'),
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of _____.'), 'coffee',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee and Bread'), jsonb_build_object('Coffee','Drink','Bread','Food')
    )::text)
  )$typed_answer_validation$,
  '22023',
  'Multiple-choice answers must be a selected choice',
  'Multiple-choice questions reject object payloads'
);
select extensions.throws_ok(
  $typed_answer_validation$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004002',
    (select id from public.activities where title='Question answer types integration test updated'),
    (jsonb_build_object(
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of coffee.'), 'Eu bebo uma xícara de café.',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee'), 'Dessert',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of _____.'), 'coffee',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee and Bread'), jsonb_build_object('Coffee','Drink','Bread','Food')
    )::text)
  )$typed_answer_validation$,
  '22023',
  'A submitted choice is not available for this question',
  'Multiple-choice questions accept only configured choices'
);
select extensions.throws_ok(
  $typed_answer_validation$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004002',
    (select id from public.activities where title='Question answer types integration test updated'),
    (jsonb_build_object(
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of coffee.'), 'Eu bebo uma xícara de café.',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee'), 'Drink',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of _____.'), 'coffee',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee and Bread'), jsonb_build_object('Coffee','Drink','Cake','Food')
    )::text)
  )$typed_answer_validation$,
  '22023',
  'A matching answer contains an unknown item',
  'Matching answers reject unknown left-side keys'
);
select extensions.throws_ok(
  $typed_answer_validation$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004002',
    (select id from public.activities where title='Question answer types integration test updated'),
    (jsonb_build_object(
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of coffee.'), 'Eu bebo uma xícara de café.',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee'), 'Drink',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of _____.'), 'coffee',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee and Bread'), jsonb_build_object('Coffee','Dessert','Bread','Food')
    )::text)
  )$typed_answer_validation$,
  '22023',
  'A matching answer contains an unavailable choice',
  'Matching answers accept only configured right-side choices'
);
select extensions.lives_ok(
  $typed_answer_validation$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004002',
    (select id from public.activities where title='Question answer types integration test updated'),
    (jsonb_build_object(
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of coffee.'), 'Eu bebo uma xícara de café.',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee'), 'Drink',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of _____.'), 'coffee',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee and Bread'), jsonb_build_object('Coffee','Drink','Bread','Food')
    )::text)
  )$typed_answer_validation$,
  'Student can submit valid written, fill-blank, multiple-choice, and matching answers'
);

select * from extensions.finish();
rollback;
,
  'An active student can create a calendar subscription token'
);
select extensions.is(
  (select count(*)::integer
   from public.calendar_feed_tokens
   where id = current_setting('test.calendar_feed_token_id')::uuid
     and user_id = '00000000-0000-0000-0000-000000000002'
     and revoked_at is null),
  1,
  'The calendar token is stored against its owning account'
);
select extensions.is(
  (select char_length(token_hash)::integer
   from public.calendar_feed_tokens
   where id = current_setting('test.calendar_feed_token_id')::uuid),
  64,
  'Only a SHA-256 digest is stored for the calendar bearer token'
);
select extensions.is(
  public.revoke_calendar_feed_token(current_setting('test.calendar_feed_token_id')::uuid),
  true,
  'An account can revoke its own calendar subscription'
);
select extensions.is(
  (select count(*)::integer
   from public.calendar_feed_tokens
   where id = current_setting('test.calendar_feed_token_id')::uuid
     and revoked_at is null),
  0,
  'A revoked calendar subscription is no longer active'
);

select extensions.is(public.is_admin(), false, 'A student is not treated as an administrator');

select extensions.is(
  (select count(*)::integer from public.class_sessions where class_id='00000000-0000-0000-0000-000000001001'),
  4,
  'An enrolled student can read the scheduled sessions for their own class'
);
select extensions.is(
  (select count(*)::integer from public.recurrence_rules where class_id='00000000-0000-0000-0000-000000001001'),
  0,
  'Students cannot read teacher-managed recurrence rules'
);
select extensions.throws_ok(
  $class_schedule_student_auth$select * from public.create_class_weekly_schedule(
    '00000000-0000-0000-0000-000000001001',
    array[5]::smallint[],
    '17:00'::time,
    60,
    '2027-01-01'::date,
    '2027-01-31'::date,
    null
  )$class_schedule_student_auth$,
  '42501',
  'Somente o administrador pode configurar horários de turma.',
  'Student cannot create recurring class schedules'
);
select extensions.throws_ok(
  $$select public.cancel_class_recurrence((select id from public.recurrence_rules where class_id='00000000-0000-0000-0000-000000001001' limit 1))$$,
  '42501',
  'Somente o administrador pode remover horários de turma.',
  'Student cannot cancel a class recurrence'
);
select extensions.is(
  (select count(*)::integer from public.modules where id = '00000000-0000-0000-0000-000000003001'),
  1,
  'Active student can read module metadata assigned to their class before any activity is released'
);
select extensions.is(
  (select count(*)::integer from public.modules where id = '00000000-0000-0000-0000-000000003002'),
  0,
  'Active student cannot read a module that is not assigned to their class'
);
select extensions.is(
  (select count(*)::integer from public.activities),
  0,
  'Student cannot see draft activities'
);
select extensions.is(
  (select count(*)::integer from public.activity_item_keys),
  0,
  'Student cannot read teacher answer keys'
);
select extensions.throws_ok(
  $$select public.create_module_activity_with_questions(
    '00000000-0000-0000-0000-000000003001',
    'Unauthorized activity',
    'Must be rejected.',
    null,
    '[{"prompt":"Question","expected_answer":"Answer"}]'::jsonb
  )$$,
  '42501',
  'Admin access required',
  'Student cannot create teacher activities'
);
select extensions.throws_ok(
  $module_batch_auth_test$select public.create_module_activity_batch(
    '00000000-0000-0000-0000-000000001001',
    '00000000-0000-0000-0000-000000003001',
    array['00000000-0000-0000-0000-000000005001'::uuid]
  )$module_batch_auth_test$,
  '42501',
  'Admin access required',
  'Student cannot assemble release batches'
);
select extensions.throws_ok(
  $recurrence_auth_test$select public.create_charge_with_recurrence(
    '00000000-0000-0000-0000-000000000002',
    50.00,
    current_date,
    'monthly',
    null
  )$recurrence_auth_test$,
  '42501',
  'Somente o administrador pode registrar cobranças.',
  'Student cannot create recurring charges'
);
select extensions.throws_ok(
  $$insert into public.enrollments (class_id, student_id, status)
    values (
      '00000000-0000-0000-0000-000000001002',
      '00000000-0000-0000-0000-000000000002',
      'active'
    )$$,
  '42501',
  null,
  'Student cannot enroll an account into another class'
);

-- The second batch cannot bypass the first. Only batch one is released.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);

select extensions.is(
  public.cancel_class_recurrence((
    select id from public.recurrence_rules
    where class_id='00000000-0000-0000-0000-000000001001' and weekday=1
  )),
  2,
  'Admin can cancel the future dates belonging to one weekday recurrence'
);
select extensions.is(
  (select count(*)::integer from public.class_sessions
   where class_id='00000000-0000-0000-0000-000000001001' and status='canceled'),
  2,
  'Removing one recurrence cancels only its future scheduled occurrences'
);
select extensions.is(
  (select count(*)::integer from public.class_sessions
   where class_id='00000000-0000-0000-0000-000000001001' and status='scheduled'),
  2,
  'Other weekdays in the same class remain scheduled'
);

select extensions.throws_ok(
  $$select public.release_activity_batch('00000000-0000-0000-0000-000000007002')$$,
  '22023',
  'Release the earlier activity batch first',
  'A later module batch cannot be released before the earlier batch'
);
select extensions.lives_ok(
  $$select public.release_activity_batch('00000000-0000-0000-0000-000000007001')$$,
  'Admin can release the first activity batch'
);

-- The student is notified when the batch is actually released, not while it is a draft.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.notifications
   where recipient_id='00000000-0000-0000-0000-000000000002'
     and notification_type='activity_released'
     and related_entity_type='activity'
     and related_entity_id='00000000-0000-0000-0000-000000005001'),
  1,
  'Releasing a class batch creates one notification for its enrolled student'
);

-- Student A sees the released activity in their own class, not the other class.
select extensions.is(
  (select count(*)::integer from public.activities),
  1,
  'Student A sees exactly the activity released to Class A'
);
select extensions.is(
  (select count(*)::integer from public.activities where id = '00000000-0000-0000-0000-000000005001'),
  1,
  'Student A can read their released activity'
);
select extensions.is(
  (select count(*)::integer from public.activity_items
   where activity_id = '00000000-0000-0000-0000-000000005001'),
  2,
  'Student A can read prompts belonging to a released activity'
);
select extensions.ok(
  (select count(*)::integer from public.get_student_module_activity_preview()) >= 3,
  'Student A can preview every activity position in the assigned module'
);
select extensions.is(
  (select count(*)::integer from public.get_student_module_activity_preview()
   where is_released and activity_title is not null and activity_id is not null),
  1,
  'Student A receives activity metadata only for the individually released activity'
);
select extensions.ok(
  (select count(*)::integer from public.get_student_module_activity_preview()
   where not is_released and activity_title is null and activity_id is null) >= 2,
  'Unreleased activities expose their positions but not their titles or IDs'
);
select extensions.is(
  (select count(*)::integer from public.activity_release_batches),
  1,
  'Student A can read only their released class batch'
);
select extensions.is(
  (select count(*)::integer from public.activity_item_keys),
  0,
  'Student A still cannot read answer keys after release'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.class_sessions),
  0,
  'A student enrolled in another class cannot see this class schedule'
);
select extensions.is(
  (select count(*)::integer from public.activities),
  0,
  'Student B cannot see Class A releases'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000004', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000004","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.activities),
  0,
  'An inactive student profile cannot read released activities'
);
select extensions.is(
  (select count(*)::integer from public.get_student_module_activity_preview()),
  0,
  'An inactive student profile cannot access activity previews'
);
select extensions.is(
  (select count(*)::integer from public.modules),
  0,
  'An inactive student profile cannot read assigned module metadata'
);
select extensions.is(
  (select count(*)::integer from public.payment_settings),
  0,
  'An inactive student profile cannot read payment instructions'
);

-- An Auth identity created without an administrator invitation must not receive
-- a Buddy Class profile or gain access to student-facing content.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000005', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000005","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.profiles where id = '00000000-0000-0000-0000-000000000005'),
  0,
  'An uninvited Auth identity does not receive a Buddy Class profile'
);
select extensions.is(
  (select count(*)::integer from public.student_profiles where profile_id = '00000000-0000-0000-0000-000000000005'),
  0,
  'An uninvited Auth identity does not receive a student profile'
);
select extensions.is(
  (select count(*)::integer from public.modules),
  0,
  'An uninvited Auth identity cannot read module metadata'
);
select extensions.is(
  (select count(*)::integer from public.activities),
  0,
  'An uninvited Auth identity cannot read student activities'
);

-- Responses: class ownership, teacher review between attempts, and a hard cap of three.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select extensions.throws_ok(
  $$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004001',
    '00000000-0000-0000-0000-000000005001',
    '{"answer":"good morning"}'
  )$$,
  '42501',
  'Activity is not available for this active enrollment',
  'Student B cannot submit to Student A enrollment'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.throws_ok(
  $$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004001',
    '00000000-0000-0000-0000-000000005001',
    'not-json'
  )$$,
  '22023',
  'Responses must be sent as a JSON object keyed by question id',
  'Student responses must be valid JSON objects'
);
select extensions.throws_ok(
  $$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004001',
    '00000000-0000-0000-0000-000000005001',
    '{"00000000-0000-0000-0000-000000006001":"good morning","wrong-question-id":"good afternoon"}'
  )$$,
  '22023',
  'A submitted question is not part of the current attempt',
  'Student cannot submit answers for question IDs outside the attempt'
);
select extensions.throws_ok(
  $$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004001',
    '00000000-0000-0000-0000-000000005001',
    '{"00000000-0000-0000-0000-000000006001":123,"00000000-0000-0000-0000-000000006004":"good afternoon"}'
  )$$,
  '22023',
  'Text answers must be strings',
  'Student answer values must use supported string or matching-object shapes'
);
select extensions.lives_ok(
  $$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004001',
    '00000000-0000-0000-0000-000000005001',
    '{"00000000-0000-0000-0000-000000006001":"good morning","00000000-0000-0000-0000-000000006004":"good afternoon"}'
  )$$,
  'Student A can submit all questions in their first activity attempt'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.notifications
   where recipient_id='00000000-0000-0000-0000-000000000001'
     and notification_type='student_response'
     and related_entity_type='student_response'
     and related_entity_id=(select id from public.student_responses
       where enrollment_id='00000000-0000-0000-0000-000000004001'
         and activity_id='00000000-0000-0000-0000-000000005001'
         and attempt_number=1)),
  1,
  'Student submission creates one actionable notification for the administrator'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.throws_ok(
  $$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004001',
    '00000000-0000-0000-0000-000000005001',
    '{"answer":"another answer"}'
  )$$,
  '42501',
  'The previous attempt must be evaluated by the teacher before retrying',
  'Student cannot retry before a published teacher evaluation'
);
select extensions.throws_ok(
  $$insert into public.evaluation_attempts
    (response_id, result, feedback, evaluator, created_by, published_at)
    select id, 'correct', 'Unauthorized', 'teacher',
      '00000000-0000-0000-0000-000000000002', now()
    from public.student_responses
    where enrollment_id = '00000000-0000-0000-0000-000000004001'
      and activity_id = '00000000-0000-0000-0000-000000005001'
      and attempt_number = 1$$,
  '42501',
  null,
  'Student cannot publish teacher evaluations'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.lives_ok(
  $$insert into public.evaluation_attempts
    (response_id, result, feedback, evaluator, created_by, published_at)
    select id, 'almost', 'Teacher feedback 1', 'teacher',
      '00000000-0000-0000-0000-000000000001', now()
    from public.student_responses
    where enrollment_id = '00000000-0000-0000-0000-000000004001'
      and activity_id = '00000000-0000-0000-0000-000000005001'
      and attempt_number = 1$$,
  'Teacher can publish feedback for the student response'
);
select extensions.is(
  (select count(*)::integer from public.notifications
   where recipient_id = '00000000-0000-0000-0000-000000000002'
     and notification_type = 'activity_feedback'),
  1,
  'Publishing teacher feedback creates exactly one student notification'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.lives_ok(
  $$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004001',
    '00000000-0000-0000-0000-000000005001',
    '{"00000000-0000-0000-0000-000000006001":"good morning again","00000000-0000-0000-0000-000000006004":"good afternoon"}'
  )$$,
  'Student can retry all questions after a legacy correction without item-level feedback'
);
select extensions.is(
  (select max(attempt_number)::integer from public.student_responses
   where enrollment_id = '00000000-0000-0000-0000-000000004001'
     and activity_id = '00000000-0000-0000-0000-000000005001'),
  2,
  'The retry is recorded as attempt two'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.lives_ok(
  $$select public.publish_teacher_evaluation(
    (select id from public.student_responses
     where enrollment_id='00000000-0000-0000-0000-000000004001'
       and activity_id='00000000-0000-0000-0000-000000005001'
       and attempt_number=2),
    'Revise somente a tradução de good afternoon.',
    jsonb_build_array(
      jsonb_build_object('activity_item_id','00000000-0000-0000-0000-000000006001','result','correct','feedback','Muito bem.'),
      jsonb_build_object('activity_item_id','00000000-0000-0000-0000-000000006004','result','needs_revision','feedback','Confira a tradução de afternoon.')
    )
  )$$,
  'Teacher can publish a distinct result and comment for each question on attempt two'
);
select extensions.is(
  (select count(*)::integer
   from public.activity_evaluation_item_feedback f
   join public.evaluation_attempts ea on ea.id=f.evaluation_attempt_id
   where ea.response_id=(select id from public.student_responses
     where enrollment_id='00000000-0000-0000-0000-000000004001'
       and activity_id='00000000-0000-0000-0000-000000005001'
       and attempt_number=2)),
  2,
  'Question-level evaluation stores a result for every activity item'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.lives_ok(
  $$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004001',
    '00000000-0000-0000-0000-000000005001',
    '{"00000000-0000-0000-0000-000000006004":"good afternoon"}'
  )$$,
  'Student can retry only the question marked for revision'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.lives_ok(
  $$select public.publish_teacher_evaluation(
    (select id from public.student_responses
     where enrollment_id='00000000-0000-0000-0000-000000004001'
       and activity_id='00000000-0000-0000-0000-000000005001'
       and attempt_number=3),
    '',
    jsonb_build_array(
      jsonb_build_object('activity_item_id','00000000-0000-0000-0000-000000006001','result','correct','feedback','Resposta mantida.'),
      jsonb_build_object('activity_item_id','00000000-0000-0000-0000-000000006004','result','correct','feedback','Agora está correto.')
    )
  )$$,
  'Teacher can publish the final question-level correction on attempt three'
);
select extensions.is(
  (select count(*)::integer
   from public.activity_evaluation_item_feedback f
   join public.evaluation_attempts ea on ea.id=f.evaluation_attempt_id
   where ea.response_id=(select id from public.student_responses
     where enrollment_id='00000000-0000-0000-0000-000000004001'
       and activity_id='00000000-0000-0000-0000-000000005001'
       and attempt_number=3)
     and f.result='correct'),
  2,
  'Previously approved questions remain correct while the reviewed answer is updated'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.throws_ok(
  $$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004001',
    '00000000-0000-0000-0000-000000005001',
    '{"answer":"fourth attempt"}'
  )$$,
  '22023',
  'Maximum of three attempts reached',
  'The response workflow enforces a maximum of three attempts'
);
select extensions.is(
  (select count(*)::integer from public.student_responses),
  3,
  'Only three student attempts were persisted'
);

-- Release the remaining batches and verify class-level isolation in both directions.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.lives_ok(
  $$select public.release_activity_batch('00000000-0000-0000-0000-000000007002')$$,
  'Admin can release the second Class A batch after the first'
);
select extensions.lives_ok(
  $release_activity_test$select public.release_activities_to_class(
    '00000000-0000-0000-0000-000000001002',
    '00000000-0000-0000-0000-000000003001',
    array['00000000-0000-0000-0000-000000005003'::uuid]
  )$release_activity_test$,
  'Admin can release a single selected activity directly to Class B'
);
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.throws_ok(
  $edit_released_activity_test$select public.update_module_activity_with_questions(
    '00000000-0000-0000-0000-000000005003',
    'Attempted edit after individual release',
    'This edit must be rejected.',
    null,
    '[{"prompt":"Question after release","answer_type":"written","expected_answer":"Cannot change"}]'::jsonb
  )$edit_released_activity_test$,
  '22023',
  'Esta atividade já foi liberada ou respondida. Para preservar o histórico, não é possível editar seu conteúdo.',
  'Admin cannot edit an activity after its individual class release'
);

select extensions.lives_ok(
  $legacy_release_batch_test$select public.release_activity_batch('00000000-0000-0000-0000-000000007003')$legacy_release_batch_test$,
  'Admin can release the first Class B batch'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.activities),
  2,
  'Student A sees both activities released to Class A'
);
select extensions.is(
  (select count(*)::integer from public.activities where id = '00000000-0000-0000-0000-000000005003'),
  0,
  'Student A cannot read the Class B activity'
);
select extensions.is(
  (select count(*)::integer from public.evaluation_attempts),
  3,
  'Student A can read only their own published evaluations'
);
select extensions.is(
  (select count(*)::integer from public.student_responses),
  3,
  'Student A can read only their own responses'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.activities),
  1,
  'Student B sees only the activity released to Class B'
);
select extensions.is(
  (select count(*)::integer from public.activity_release_batches),
  1,
  'Student B cannot read Class A release batches'
);

-- Finance: own-record reads, active-student payment instructions and admin-only writes.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.charges),
  1,
  'Student A can read only their own charge'
);
select extensions.is(
  (select count(*)::integer from public.payment_settings),
  1,
  'Active student can read the shared payment instructions'
);
select extensions.throws_ok(
  $$select public.confirm_charge_payment(
    '00000000-0000-0000-0000-000000008002',
    'unauthorized payment'
  )$$,
  'P0001',
  'Somente o administrador pode confirmar pagamentos.',
  'Student cannot confirm a charge'
);
select extensions.throws_ok(
  $$select public.cancel_charge('00000000-0000-0000-0000-000000008002')$$,
  'P0001',
  'Somente o administrador pode cancelar cobranças.',
  'Student cannot cancel a charge'
);
select extensions.lives_ok(
  $$update public.charges set status = 'paid'
    where id = '00000000-0000-0000-0000-000000008002'$$,
  'Student update against another student charge is filtered by RLS'
);
select extensions.lives_ok(
  $$update public.payment_settings set pix_key = 'student-write'
    where id = 1$$,
  'Student update against shared payment settings is filtered by RLS'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.is(
  (select status::text from public.charges
   where id = '00000000-0000-0000-0000-000000008002'),
  'pending',
  'Student update did not change another student charge'
);
select extensions.is(
  (select pix_key from public.payment_settings where id = 1),
  'integration-test-key',
  'Student update did not change payment settings'
);
select extensions.lives_ok(
  $$select public.confirm_charge_payment(
    '00000000-0000-0000-0000-000000008001',
    'Confirmed by integration test'
  )$$,
  'Admin can confirm an open charge'
);
select extensions.is(
  (select status::text from public.charges
   where id = '00000000-0000-0000-0000-000000008001'),
  'paid',
  'Charge status changes to paid after confirmation'
);
select extensions.is(
  (select count(*)::integer from public.payment_records
   where charge_id = '00000000-0000-0000-0000-000000008001'),
  1,
  'Payment confirmation creates exactly one payment record'
);
select extensions.lives_ok(
  $$select public.cancel_charge('00000000-0000-0000-0000-000000008002')$$,
  'Admin can cancel a pending charge'
);
select extensions.is(
  (select status::text from public.charges
   where id = '00000000-0000-0000-0000-000000008002'),
  'canceled',
  'Canceled charge is persisted as canceled'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000002', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000002","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.payment_records),
  1,
  'Student A can read their own payment record'

);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}', true);
select extensions.is(
  (select count(*)::integer from public.payment_records),
  0,
  'Student B cannot read Student A payment records'
);


-- Direct API submissions must match each question's configured answer type and options.
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000001","role":"authenticated"}', true);
select extensions.lives_ok(
  $typed_answer_validation$select public.release_activities_to_class(
    '00000000-0000-0000-0000-000000001002',
    '00000000-0000-0000-0000-000000003001',
    array[(select id from public.activities where title='Question answer types integration test updated')::uuid]
  )$typed_answer_validation$,
  'Admin can individually release the typed activity to Class B'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000003', true);
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000003","role":"authenticated"}', true);

select extensions.throws_ok(
  $typed_answer_validation$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004002',
    (select id from public.activities where title='Question answer types integration test updated'),
    (jsonb_build_object(
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of coffee.'), 'Eu bebo uma xícara de café.',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee'), jsonb_build_object('choice','Drink'),
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of _____.'), 'coffee',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee and Bread'), jsonb_build_object('Coffee','Drink','Bread','Food')
    )::text)
  )$typed_answer_validation$,
  '22023',
  'Multiple-choice answers must be a selected choice',
  'Multiple-choice questions reject object payloads'
);
select extensions.throws_ok(
  $typed_answer_validation$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004002',
    (select id from public.activities where title='Question answer types integration test updated'),
    (jsonb_build_object(
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of coffee.'), 'Eu bebo uma xícara de café.',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee'), 'Dessert',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of _____.'), 'coffee',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee and Bread'), jsonb_build_object('Coffee','Drink','Bread','Food')
    )::text)
  )$typed_answer_validation$,
  '22023',
  'A submitted choice is not available for this question',
  'Multiple-choice questions accept only configured choices'
);
select extensions.throws_ok(
  $typed_answer_validation$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004002',
    (select id from public.activities where title='Question answer types integration test updated'),
    (jsonb_build_object(
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of coffee.'), 'Eu bebo uma xícara de café.',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee'), 'Drink',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of _____.'), 'coffee',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee and Bread'), jsonb_build_object('Coffee','Drink','Cake','Food')
    )::text)
  )$typed_answer_validation$,
  '22023',
  'A matching answer contains an unknown item',
  'Matching answers reject unknown left-side keys'
);
select extensions.throws_ok(
  $typed_answer_validation$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004002',
    (select id from public.activities where title='Question answer types integration test updated'),
    (jsonb_build_object(
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of coffee.'), 'Eu bebo uma xícara de café.',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee'), 'Drink',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of _____.'), 'coffee',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee and Bread'), jsonb_build_object('Coffee','Dessert','Bread','Food')
    )::text)
  )$typed_answer_validation$,
  '22023',
  'A matching answer contains an unavailable choice',
  'Matching answers accept only configured right-side choices'
);
select extensions.lives_ok(
  $typed_answer_validation$select public.submit_student_response(
    '00000000-0000-0000-0000-000000004002',
    (select id from public.activities where title='Question answer types integration test updated'),
    (jsonb_build_object(
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of coffee.'), 'Eu bebo uma xícara de café.',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee'), 'Drink',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='I drink a cup of _____.'), 'coffee',
      (select i.id::text from public.activity_items i where i.activity_id=(select id from public.activities where title='Question answer types integration test updated') and i.prompt='Coffee and Bread'), jsonb_build_object('Coffee','Drink','Bread','Food')
    )::text)
  )$typed_answer_validation$,
  'Student can submit valid written, fill-blank, multiple-choice, and matching answers'
);

select * from extensions.finish();
rollback;

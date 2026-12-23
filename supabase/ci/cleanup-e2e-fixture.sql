-- LOCAL/CI ONLY: never run against the production Supabase project.
-- Requires the dedicated ephemeral CI administrator before cleanup.
do $environment_guard$
begin
  if not exists (
    select 1 from auth.users
    where id = '00000000-0000-4000-8000-00000000c1a0'
      and email = 'ci-admin@buddyclass.invalid'
  ) then
    raise exception 'E2E fixture cleanup is restricted to the ephemeral CI Supabase database.';
  end if;
end;
$environment_guard$;

-- Remove only the fixed E2E fixture IDs created by seed-e2e-fixture.sql.
-- The two reserved .invalid Auth identities are removed separately by the CI workflow.
begin;

do $qa$
begin
  if not exists (
    select 1 from auth.users
    where email = 'e2e-admin@buddyclass.invalid'
      and raw_user_meta_data->>'buddyclass_qa' = 'true'
      and raw_user_meta_data->>'buddyclass_qa_seed' = 'mobile-e2e-v1'
  ) or not exists (
    select 1 from auth.users
    where email = 'e2e-student@buddyclass.invalid'
      and raw_user_meta_data->>'buddyclass_qa' = 'true'
      and raw_user_meta_data->>'buddyclass_qa_seed' = 'mobile-e2e-v1'
  ) then
    raise exception 'Cleanup aborted: both reserved E2E accounts and their E2E markers must exist.';
  end if;
end;
$qa$;

-- Notifications reference recipient profiles. Remove only notifications belonging
-- to the two reserved E2E identities before the workflow deletes those Auth users.
delete from public.notifications
where recipient_id in (
  select id from public.profiles
  where email in ('e2e-admin@buddyclass.invalid','e2e-student@buddyclass.invalid')
);

delete from public.evaluation_attempts
where response_id in (
  select id from public.student_responses
  where activity_id in (
    'e1000000-0000-4000-8000-000000000007',
    'e1000000-0000-4000-8000-000000000008'
  )
);

delete from public.student_responses
where activity_id in (
  'e1000000-0000-4000-8000-000000000007',
  'e1000000-0000-4000-8000-000000000008',
  'e1000000-0000-4000-8000-000000000021',
  'e1000000-0000-4000-8000-000000000022'
);

delete from public.payment_records
where charge_id in (
  'e1000000-0000-4000-8000-000000000018'
);

delete from public.charges
where id in (
  'e1000000-0000-4000-8000-000000000016',
  'e1000000-0000-4000-8000-000000000017',
  'e1000000-0000-4000-8000-000000000018',
  'e1000000-0000-4000-8000-000000000019'
);

delete from public.billing_schedules where id = 'e1000000-0000-4000-8000-000000000015';
delete from public.billing_profiles
where student_id = (select id from auth.users where email = 'e2e-student@buddyclass.invalid');

delete from public.activity_releases
where class_id = 'e1000000-0000-4000-8000-000000000001'
  and activity_id in (
    'e1000000-0000-4000-8000-000000000007',
    'e1000000-0000-4000-8000-000000000008'
  );

delete from public.activity_release_batch_items
where batch_id in (
  'e1000000-0000-4000-8000-000000000005',
  'e1000000-0000-4000-8000-000000000006'
);
delete from public.activity_item_keys
where activity_item_id in (
  'e1000000-0000-4000-8000-000000000009',
  'e1000000-0000-4000-8000-000000000010'
);
delete from public.activity_items
where id in (
  'e1000000-0000-4000-8000-000000000009',
  'e1000000-0000-4000-8000-000000000010'
);
delete from public.activities
where id in (
  'e1000000-0000-4000-8000-000000000007',
  'e1000000-0000-4000-8000-000000000008',
  'e1000000-0000-4000-8000-000000000021',
  'e1000000-0000-4000-8000-000000000022'
);
delete from public.activity_release_batches
where id in (
  'e1000000-0000-4000-8000-000000000005',
  'e1000000-0000-4000-8000-000000000006'
);

-- The schedule E2E creates additional recurrence rows with generated IDs.
-- Scope cleanup to the dedicated fixture class, not only the static seed IDs.
delete from public.class_sessions
where class_id = 'e1000000-0000-4000-8000-000000000001'
   or id in (
     'e1000000-0000-4000-8000-000000000012',
     'e1000000-0000-4000-8000-000000000013',
     'e1000000-0000-4000-8000-000000000014'
   );
delete from public.recurrence_rules
where class_id = 'e1000000-0000-4000-8000-000000000001'
   or id = 'e1000000-0000-4000-8000-000000000011';

delete from public.enrollments where id = 'e1000000-0000-4000-8000-000000000002';
delete from public.class_modules
where class_id = 'e1000000-0000-4000-8000-000000000001';
delete from public.classes where id = 'e1000000-0000-4000-8000-000000000001';
delete from public.modules
where id in (
  'e1000000-0000-4000-8000-000000000004',
  'e1000000-0000-4000-8000-000000000020'
);
delete from public.courses where id = 'e1000000-0000-4000-8000-000000000003';

commit;

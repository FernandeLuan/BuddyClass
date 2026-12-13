-- Remove only the synthetic dataset created by 202612130016_demo_dataset.sql.
-- Real teacher/admin accounts and any non-demo records are intentionally preserved.
begin;

create temporary table _buddyclass_demo_users on commit drop as
select id from auth.users
where raw_user_meta_data ->> 'buddyclass_demo' = 'true'
  and raw_user_meta_data ->> 'demo_seed' = '202612130016';

create temporary table _buddyclass_demo_classes on commit drop as
select id from public.classes
where name like '[DEMO]%' or id::text like 'd3100000-%';

create temporary table _buddyclass_demo_courses on commit drop as
select id from public.courses
where name like '[DEMO]%' or id::text like 'd3200000-%';

create temporary table _buddyclass_demo_modules on commit drop as
select m.id from public.modules m
left join _buddyclass_demo_courses c on c.id=m.course_id
where c.id is not null or m.title like '[DEMO]%' or m.id::text like 'd3210000-%';

delete from public.notifications
where id::text like 'd3600000-%'
   or recipient_id in (select id from _buddyclass_demo_users)
   or related_entity_id in (
     select ea.id from public.evaluation_attempts ea
     join public.student_responses sr on sr.id=ea.response_id
     join public.enrollments e on e.id=sr.enrollment_id
     where e.student_id in (select id from _buddyclass_demo_users)
   );

-- Also remove feedback and responses attached to demo activities, even if an old
-- test enrollment was not tagged as a demo auth user.
delete from public.evaluation_attempts
where response_id in (
  select sr.id
  from public.student_responses sr
  where sr.activity_id in (
    select a.id from public.activities a
    where a.module_id in (select id from _buddyclass_demo_modules)
       or a.id::text like 'd3300000-%'
  )
);

delete from public.student_responses
where activity_id in (
  select a.id from public.activities a
  where a.module_id in (select id from _buddyclass_demo_modules)
     or a.id::text like 'd3300000-%'
);

delete from public.audit_logs where actor_id in (select id from _buddyclass_demo_users);

delete from public.evaluation_attempts
where response_id in (
  select sr.id from public.student_responses sr
  join public.enrollments e on e.id=sr.enrollment_id
  where e.student_id in (select id from _buddyclass_demo_users)
);

delete from public.student_responses
where enrollment_id in (select id from public.enrollments where student_id in (select id from _buddyclass_demo_users));

delete from public.help_requests
where enrollment_id in (select id from public.enrollments where student_id in (select id from _buddyclass_demo_users));

delete from public.payment_records
where charge_id in (select id from public.charges where student_id in (select id from _buddyclass_demo_users));
delete from public.charges where student_id in (select id from _buddyclass_demo_users);
delete from public.billing_schedules where student_id in (select id from _buddyclass_demo_users);
delete from public.billing_profiles where student_id in (select id from _buddyclass_demo_users);

delete from public.activity_release_batches
where class_id in (select id from _buddyclass_demo_classes)
   or module_id in (select id from _buddyclass_demo_modules);

delete from public.activities
where module_id in (select id from _buddyclass_demo_modules)
   or id::text like 'd3300000-%';

delete from public.class_modules
where class_id in (select id from _buddyclass_demo_classes)
   or module_id in (select id from _buddyclass_demo_modules);

delete from public.enrollments
where student_id in (select id from _buddyclass_demo_users)
   or class_id in (select id from _buddyclass_demo_classes);

delete from public.class_sessions where class_id in (select id from _buddyclass_demo_classes);
delete from public.recurrence_rules where class_id in (select id from _buddyclass_demo_classes);
delete from public.classes where id in (select id from _buddyclass_demo_classes);
delete from public.modules where id in (select id from _buddyclass_demo_modules);
delete from public.courses where id in (select id from _buddyclass_demo_courses);

-- Auth deletion cascades to profiles, student_profiles and auth identities.
delete from auth.users where id in (select id from _buddyclass_demo_users);

commit;

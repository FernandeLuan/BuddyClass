-- Remove only the Buddy Class demo dataset. Run manually in Supabase SQL Editor.
begin;
do $cleanup$
declare
  demo_students uuid[];
  demo_classes uuid[];
  demo_courses uuid[];
  demo_modules uuid[];
  demo_activities uuid[];
  demo_enrollments uuid[];
  demo_responses uuid[];
  demo_charges uuid[];
begin
  select coalesce(array_agg(id),'{}'::uuid[]) into demo_students
  from auth.users
  where raw_user_meta_data->>'buddyclass_demo'='true'
    and raw_user_meta_data->>'demo_seed'='202612130016';

  select coalesce(array_agg(id),'{}'::uuid[]) into demo_classes
  from public.classes where name like '[DEMO]%';
  select coalesce(array_agg(id),'{}'::uuid[]) into demo_courses
  from public.courses where name like '[DEMO]%';
  select coalesce(array_agg(id),'{}'::uuid[]) into demo_modules
  from public.modules where title like '[DEMO]%';
  select coalesce(array_agg(id),'{}'::uuid[]) into demo_activities
  from public.activities where title like '[DEMO]%' and module_id=any(demo_modules);
  select coalesce(array_agg(id),'{}'::uuid[]) into demo_enrollments
  from public.enrollments where student_id=any(demo_students) or class_id=any(demo_classes);
  select coalesce(array_agg(id),'{}'::uuid[]) into demo_responses
  from public.student_responses where enrollment_id=any(demo_enrollments) or activity_id=any(demo_activities);
  select coalesce(array_agg(id),'{}'::uuid[]) into demo_charges
  from public.charges where student_id=any(demo_students);

  delete from public.notifications
  where recipient_id=any(demo_students)
     or related_entity_id in (select id from public.evaluation_attempts where response_id=any(demo_responses))
     or (title like '[DEMO]%' and recipient_id in (select id from public.profiles where role='admin'));
  delete from public.payment_records where charge_id=any(demo_charges);
  delete from public.evaluation_attempts where response_id=any(demo_responses);
  delete from public.student_responses where id=any(demo_responses);
  delete from public.help_requests where enrollment_id=any(demo_enrollments);
  delete from public.enrollments where id=any(demo_enrollments);
  delete from public.charges where id=any(demo_charges);
  delete from public.billing_schedules where student_id=any(demo_students);
  delete from public.billing_profiles where student_id=any(demo_students);
  delete from public.class_sessions where class_id=any(demo_classes);
  delete from public.recurrence_rules where class_id=any(demo_classes);
  delete from public.activities where id=any(demo_activities);
  delete from public.activity_release_batches where class_id=any(demo_classes);
  delete from public.class_modules where class_id=any(demo_classes) or module_id=any(demo_modules);
  delete from public.modules where id=any(demo_modules);
  delete from public.courses where id=any(demo_courses);
  delete from public.classes where id=any(demo_classes);
  delete from auth.users
  where raw_user_meta_data->>'buddyclass_demo'='true'
    and raw_user_meta_data->>'demo_seed'='202612130016';
end
$cleanup$;
commit;

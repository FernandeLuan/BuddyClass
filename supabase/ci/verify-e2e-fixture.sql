do $verify$
declare
  v_student uuid;
  v_admin uuid;
begin
  select id into v_student from auth.users where email = 'e2e-student@buddyclass.invalid';
  select id into v_admin from auth.users where email = 'e2e-admin@buddyclass.invalid';

  if not exists (select 1 from public.profiles where id = v_admin and role = 'admin') then
    raise exception 'E2E fixture did not promote the dedicated E2E administrator.';
  end if;
  if not exists (select 1 from public.profiles where id = v_student and role = 'student') then
    raise exception 'E2E fixture did not preserve the dedicated E2E student role.';
  end if;
  if not exists (select 1 from public.student_profiles where profile_id = v_student and account_status = 'active') then
    raise exception 'E2E student must be active.';
  end if;
  if not exists (select 1 from public.enrollments where id = 'e1000000-0000-4000-8000-000000000002' and student_id = v_student and status = 'active') then
    raise exception 'E2E active enrollment is missing.';
  end if;
  if not exists (select 1 from public.activity_release_batches where id = 'e1000000-0000-4000-8000-000000000005' and status = 'released') then
    raise exception 'Released E2E batch is missing.';
  end if;
  if not exists (select 1 from public.activity_release_batches where id = 'e1000000-0000-4000-8000-000000000006' and status = 'draft') then
    raise exception 'Draft E2E batch is missing.';
  end if;
  if not exists (
    select 1 from public.activity_releases
    where class_id = 'e1000000-0000-4000-8000-000000000001'
      and module_id = 'e1000000-0000-4000-8000-000000000004'
      and activity_id = 'e1000000-0000-4000-8000-000000000007'
  ) then
    raise exception 'Released E2E activity is missing its active class/activity grant.';
  end if;
  if exists (
    select 1 from public.activity_releases
    where class_id = 'e1000000-0000-4000-8000-000000000001'
      and activity_id = 'e1000000-0000-4000-8000-000000000008'
  ) then
    raise exception 'Draft E2E activity must not have an individual release grant.';
  end if;
  if not exists (
    select 1 from public.student_profiles
    where profile_id = (select id from auth.users where email = 'e2e-student@buddyclass.invalid')
      and post_class_material_url = 'https://drive.google.com/file/d/e2e-student-material'
  ) then
    raise exception 'The dedicated student material link is missing.';
  end if;
  if not exists (
    select 1 from public.class_modules
    where class_id = 'e1000000-0000-4000-8000-000000000001'
      and module_id = 'e1000000-0000-4000-8000-000000000020'
  ) or (select count(*) from public.activities where module_id = 'e1000000-0000-4000-8000-000000000020') <> 2 then
    raise exception 'The fully locked E2E module and its two unreleased units are missing.';
  end if;
  if exists (
    select 1 from public.activity_releases
    where class_id = 'e1000000-0000-4000-8000-000000000001'
      and module_id = 'e1000000-0000-4000-8000-000000000020'
  ) then
    raise exception 'The fully locked E2E module must not contain released activities.';
  end if;
  if not exists (select 1 from public.activities where id = 'e1000000-0000-4000-8000-000000000007' and active) then
    raise exception 'Released E2E activity is missing or inactive.';
  end if;
  if not exists (select 1 from public.activity_item_keys where activity_item_id = 'e1000000-0000-4000-8000-000000000009') then
    raise exception 'Private E2E answer key is missing.';
  end if;
  if (select count(*) from public.charges where id::text like 'e1000000-0000-4000-8000-00000000001%') <> 4 then
    raise exception 'The four E2E charge states were not seeded.';
  end if;
  if not exists (select 1 from public.payment_records where charge_id = 'e1000000-0000-4000-8000-000000000018') then
    raise exception 'The E2E paid charge must have a payment record.';
  end if;

  -- Internal trigger/event-trigger functions must never be exposed via API roles.
  if has_function_privilege('anon', 'public.activate_invited_student_after_confirmation()', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.activate_invited_student_after_confirmation()', 'EXECUTE')
    or has_function_privilege('anon', 'public.handle_new_user()', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.handle_new_user()', 'EXECUTE')
    or has_function_privilege('anon', 'public.notify_student_after_evaluation()', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.notify_student_after_evaluation()', 'EXECUTE')
    or has_function_privilege('anon', 'public.notify_student_after_feedback()', 'EXECUTE')
    or has_function_privilege('authenticated', 'public.notify_student_after_feedback()', 'EXECUTE')
    or (
      to_regprocedure('public.rls_auto_enable()') is not null
      and (
        has_function_privilege('anon', 'public.rls_auto_enable()', 'EXECUTE')
        or has_function_privilege('authenticated', 'public.rls_auto_enable()', 'EXECUTE')
      )
    ) then
    raise exception 'Internal SECURITY DEFINER trigger functions must not be executable by API roles.';
  end if;

  -- RLS predicates remain available to signed-in sessions only.
  if has_function_privilege('anon', 'public.is_admin()', 'EXECUTE')
    or has_function_privilege('anon', 'public.is_active_student()', 'EXECUTE') then
    raise exception 'SECURITY DEFINER access predicates must not be executable by anon.';
  end if;
  if not has_function_privilege('authenticated', 'public.is_admin()', 'EXECUTE')
    or not has_function_privilege('authenticated', 'public.is_active_student()', 'EXECUTE') then
    raise exception 'Authenticated users must retain access to the RLS security predicates.';
  end if;
end;
$verify$;

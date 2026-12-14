do $verify$
declare
  v_student uuid;
  v_admin uuid;
begin
  select id into v_student from auth.users where email = 'qa-student@buddyclass.invalid';
  select id into v_admin from auth.users where email = 'qa-admin@buddyclass.invalid';

  if not exists (select 1 from public.profiles where id = v_admin and role = 'admin') then
    raise exception 'QA fixture did not promote the dedicated QA administrator.';
  end if;
  if not exists (select 1 from public.profiles where id = v_student and role = 'student') then
    raise exception 'QA fixture did not preserve the dedicated QA student role.';
  end if;
  if not exists (select 1 from public.student_profiles where profile_id = v_student and account_status = 'active') then
    raise exception 'QA student must be active.';
  end if;
  if not exists (select 1 from public.enrollments where id = 'e1000000-0000-4000-8000-000000000002' and student_id = v_student and status = 'active') then
    raise exception 'QA active enrollment is missing.';
  end if;
  if not exists (select 1 from public.activity_release_batches where id = 'e1000000-0000-4000-8000-000000000005' and status = 'released') then
    raise exception 'Released QA batch is missing.';
  end if;
  if not exists (select 1 from public.activity_release_batches where id = 'e1000000-0000-4000-8000-000000000006' and status = 'draft') then
    raise exception 'Draft QA batch is missing.';
  end if;
  if not exists (select 1 from public.activities where id = 'e1000000-0000-4000-8000-000000000007' and active) then
    raise exception 'Released QA activity is missing or inactive.';
  end if;
  if not exists (select 1 from public.activity_item_keys where activity_item_id = 'e1000000-0000-4000-8000-000000000009') then
    raise exception 'Private QA answer key is missing.';
  end if;
  if (select count(*) from public.charges where id::text like 'e1000000-0000-4000-8000-00000000001%') <> 4 then
    raise exception 'The four QA charge states were not seeded.';
  end if;
  if not exists (select 1 from public.payment_records where charge_id = 'e1000000-0000-4000-8000-000000000018') then
    raise exception 'The QA paid charge must have a payment record.';
  end if;
end;
$verify$;

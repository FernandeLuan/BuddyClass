-- Students can read module metadata only for modules assigned to a class
-- where they have an active enrollment. This deliberately does not depend on
-- an activity release: the student needs the module catalog to see progress
-- totals that include activities not released yet.
drop policy if exists "modules_read_assigned_to_active_student" on public.modules;

create policy "modules_read_assigned_to_active_student" on public.modules
for select to authenticated
using (
  (select public.is_admin())
  or (
    (select public.is_active_student())
    and exists (
      select 1
      from public.class_modules cm
      join public.enrollments e on e.class_id=cm.class_id
      where cm.module_id=modules.id
        and e.student_id=(select auth.uid())
        and e.status='active'
    )
  )
);

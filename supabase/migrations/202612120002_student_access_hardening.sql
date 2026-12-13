-- Tighten student access to released content and enable student-owned submissions.
-- Apply after 202612120001_initial_schema.sql.

-- Library visibility is scoped to modules assigned to an actively enrolled class
-- and units released to that class. Admin retains full access.
drop policy if exists "courses_read_authenticated" on public.courses;
drop policy if exists "courses_read_assigned" on public.courses;
create policy "courses_read_assigned" on public.courses
for select to authenticated
using (
  (select public.is_admin())
  or exists (
    select 1
    from public.modules m
    join public.class_modules cm on cm.module_id = m.id
    join public.enrollments e on e.class_id = cm.class_id
    where m.course_id = courses.id
      and e.student_id = (select auth.uid())
      and e.status = 'active'
      and exists (
        select 1 from public.unit_releases ur
        join public.units u on u.id = ur.unit_id
        where u.module_id = m.id and ur.class_id = cm.class_id
      )
  )
);

drop policy if exists "modules_read_authenticated" on public.modules;
drop policy if exists "modules_read_released" on public.modules;
create policy "modules_read_released" on public.modules
for select to authenticated
using (
  (select public.is_admin())
  or exists (
    select 1
    from public.class_modules cm
    join public.enrollments e on e.class_id = cm.class_id
    join public.unit_releases ur on ur.class_id = cm.class_id
    join public.units u on u.id = ur.unit_id and u.module_id = modules.id
    where cm.module_id = modules.id
      and e.student_id = (select auth.uid())
      and e.status = 'active'
  )
);

drop policy if exists "units_read_authenticated" on public.units;
drop policy if exists "units_read_released" on public.units;
create policy "units_read_released" on public.units
for select to authenticated
using (
  (select public.is_admin())
  or exists (
    select 1
    from public.unit_releases ur
    join public.enrollments e on e.class_id = ur.class_id
    join public.class_modules cm on cm.class_id = ur.class_id
    where ur.unit_id = units.id
      and cm.module_id = units.module_id
      and e.student_id = (select auth.uid())
      and e.status = 'active'
  )
);

drop policy if exists "unit_versions_read_authenticated" on public.unit_versions;
drop policy if exists "unit_versions_read_released" on public.unit_versions;
create policy "unit_versions_read_released" on public.unit_versions
for select to authenticated
using (
  (select public.is_admin())
  or exists (
    select 1
    from public.unit_releases ur
    join public.enrollments e on e.class_id = ur.class_id
    join public.class_modules cm on cm.class_id = ur.class_id
    join public.units u on u.id = ur.unit_id and u.module_id = cm.module_id
    where ur.unit_id = unit_versions.unit_id
      and e.student_id = (select auth.uid())
      and e.status = 'active'
  )
);

drop policy if exists "unit_sections_read_authenticated" on public.unit_sections;
drop policy if exists "unit_sections_read_released" on public.unit_sections;
create policy "unit_sections_read_released" on public.unit_sections
for select to authenticated
using (
  (select public.is_admin())
  or exists (
    select 1
    from public.unit_versions uv
    join public.units u on u.id = uv.unit_id
    join public.unit_releases ur on ur.unit_id = u.id
    join public.class_modules cm on cm.class_id = ur.class_id and cm.module_id = u.module_id
    join public.enrollments e on e.class_id = ur.class_id
    where uv.id = unit_sections.unit_version_id
      and e.student_id = (select auth.uid())
      and e.status = 'active'
  )
);

drop policy if exists "learning_materials_read_authenticated" on public.learning_materials;
drop policy if exists "learning_materials_read_released" on public.learning_materials;
create policy "learning_materials_read_released" on public.learning_materials
for select to authenticated
using (
  (select public.is_admin())
  or exists (
    select 1
    from public.unit_sections us
    join public.unit_versions uv on uv.id = us.unit_version_id
    join public.units u on u.id = uv.unit_id
    join public.unit_releases ur on ur.unit_id = u.id
    join public.class_modules cm on cm.class_id = ur.class_id and cm.module_id = u.module_id
    join public.enrollments e on e.class_id = ur.class_id
    where us.id = learning_materials.unit_section_id
      and e.student_id = (select auth.uid())
      and e.status = 'active'
  )
);

drop policy if exists "activities_read_authenticated" on public.activities;
drop policy if exists "activities_read_released" on public.activities;
create policy "activities_read_released" on public.activities
for select to authenticated
using (
  (select public.is_admin())
  or exists (
    select 1
    from public.unit_versions uv
    join public.units u on u.id = uv.unit_id
    join public.unit_releases ur on ur.unit_id = u.id
    join public.class_modules cm on cm.class_id = ur.class_id and cm.module_id = u.module_id
    join public.enrollments e on e.class_id = ur.class_id
    where uv.id = activities.unit_version_id
      and e.student_id = (select auth.uid())
      and e.status = 'active'
  )
);

-- Students can submit responses only for activities belonging to released units
-- in one of their active class enrollments.
drop policy if exists "student_responses_insert_own_released" on public.student_responses;
create policy "student_responses_insert_own_released" on public.student_responses
for insert to authenticated
with check (
  exists (
    select 1
    from public.enrollments e
    join public.activities a on a.id = student_responses.activity_id
    join public.unit_versions uv on uv.id = a.unit_version_id
    join public.units u on u.id = uv.unit_id
    join public.unit_releases ur on ur.unit_id = u.id and ur.class_id = e.class_id
    join public.class_modules cm on cm.class_id = e.class_id and cm.module_id = u.module_id
    where e.id = student_responses.enrollment_id
      and e.student_id = (select auth.uid())
      and e.status = 'active'
      and a.active = true
  )
);

-- Students can mark only their own preparation as completed for released units.
drop policy if exists "student_preparations_insert_own_released" on public.student_preparations;
create policy "student_preparations_insert_own_released" on public.student_preparations
for insert to authenticated
with check (
  exists (
    select 1
    from public.enrollments e
    join public.unit_releases ur on ur.class_id = e.class_id
    join public.units u on u.id = ur.unit_id
    join public.class_modules cm on cm.class_id = e.class_id and cm.module_id = u.module_id
    where e.id = student_preparations.enrollment_id
      and e.student_id = (select auth.uid())
      and e.status = 'active'
      and ur.unit_id = student_preparations.unit_id
  )
);

drop policy if exists "student_preparations_update_own_released" on public.student_preparations;
create policy "student_preparations_update_own_released" on public.student_preparations
for update to authenticated
using (
  exists (
    select 1 from public.enrollments e
    where e.id = student_preparations.enrollment_id
      and e.student_id = (select auth.uid())
      and e.status = 'active'
  )
)
with check (
  exists (
    select 1
    from public.enrollments e
    join public.unit_releases ur on ur.class_id = e.class_id
    join public.class_modules cm on cm.class_id = e.class_id
    join public.units u on u.id = ur.unit_id and u.module_id = cm.module_id
    where e.id = student_preparations.enrollment_id
      and e.student_id = (select auth.uid())
      and e.status = 'active'
      and ur.unit_id = student_preparations.unit_id
  )
);

-- Students may ask the teacher for help only within their active enrollment.
drop policy if exists "help_requests_insert_own" on public.help_requests;
create policy "help_requests_insert_own" on public.help_requests
for insert to authenticated
with check (
  exists (
    select 1 from public.enrollments e
    where e.id = help_requests.enrollment_id
      and e.student_id = (select auth.uid())
      and e.status = 'active'
  )
  and (
    help_requests.unit_id is null
    or exists (
      select 1
      from public.enrollments e
      join public.unit_releases ur on ur.class_id = e.class_id
      where e.id = help_requests.enrollment_id
        and ur.unit_id = help_requests.unit_id
    )
  )
);

-- Students may change notification flags, but not recipient or message content.
revoke update on public.notifications from authenticated;
grant update (is_read, is_completed) on public.notifications to authenticated;

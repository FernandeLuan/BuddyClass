-- Allow active students to read only modules linked to their own active class enrollments.
drop policy if exists "modules_read_enrolled_students" on public.modules;
create policy "modules_read_enrolled_students"
on public.modules
for select to authenticated
using (
  archived_at is null
  and (select public.is_active_student())
  and exists (
    select 1
    from public.class_modules cm
    join public.enrollments e on e.class_id=cm.class_id
    where cm.module_id=modules.id
      and e.student_id=(select auth.uid())
      and e.status='active'
  )
);

-- Return aggregate counts, never activity titles or draft content, for linked modules only.
create or replace function public.get_student_module_activity_totals()
returns table(module_id uuid,total_activities integer)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id,count(a.id)::integer
  from public.modules m
  left join public.activities a on a.module_id=m.id
  where m.archived_at is null
    and (select public.is_active_student())
    and exists (
      select 1
      from public.class_modules cm
      join public.enrollments e on e.class_id=cm.class_id
      where cm.module_id=m.id
        and e.student_id=(select auth.uid())
        and e.status='active'
    )
  group by m.id;
$$;

revoke all on function public.get_student_module_activity_totals() from public,anon;
grant execute on function public.get_student_module_activity_totals() to authenticated;

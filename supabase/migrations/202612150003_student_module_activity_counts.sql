-- Return only aggregate activity totals for modules assigned to the active student.
-- Activity rows and question content remain protected by the released-batch RLS policy.
create or replace function public.get_student_module_activity_counts()
returns table(module_id uuid, activity_count integer)
language sql
stable
security definer
set search_path = ''
as $$
  select cm.module_id, count(distinct a.id)::integer
  from public.enrollments e
  join public.class_modules cm on cm.class_id=e.class_id
  join public.modules m on m.id=cm.module_id and m.archived_at is null
  left join public.activities a on a.module_id=cm.module_id
  where e.student_id=(select auth.uid())
    and e.status='active'
    and (select public.is_active_student())
  group by cm.module_id;
$$;

revoke all on function public.get_student_module_activity_counts() from public,anon;
grant execute on function public.get_student_module_activity_counts() to authenticated;

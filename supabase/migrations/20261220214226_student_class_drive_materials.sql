-- Return only the shared Drive folder configured for the authenticated student's active classes.
-- The function deliberately exposes no class-wide material data through a broad table query.

create or replace function public.get_student_class_materials()
returns table (
  class_id uuid,
  materials_title text,
  materials_url text
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    c.id,
    c.auxiliary_content_title,
    c.auxiliary_content_url
  from public.classes c
  join public.enrollments e
    on e.class_id = c.id
   and e.student_id = (select auth.uid())
   and e.status = 'active'
  where (select auth.uid()) is not null
    and (select public.is_active_student())
    and c.auxiliary_content_url is not null
  order by c.name;
$function$;

revoke all on function public.get_student_class_materials() from public, anon;
grant execute on function public.get_student_class_materials() to authenticated;

comment on function public.get_student_class_materials() is
  'Returns the teacher-configured shared Drive folder for each class with an active enrollment owned by the authenticated active student.';

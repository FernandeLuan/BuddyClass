-- Keep the Module 1 unit labels consistent: Unit 8 and Unit 9 (no leading zero).
update public.activities a
set title = regexp_replace(a.title, '^Unit 0([89])', 'Unit \1')
from public.modules m
join public.courses c on c.id=m.course_id
where a.module_id=m.id
  and c.name='Ingles'
  and m.position=1
  and a.position in (8,9)
  and a.title ~ '^Unit 0[89]';

-- Teacher mobile screens read the module catalog and class membership records.
-- RLS policies remain the authority for which rows can be accessed.
grant select on public.enrollments,public.class_modules,public.modules,public.courses to authenticated;
grant insert,update,delete on public.class_modules to authenticated;

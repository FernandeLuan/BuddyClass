do $verify$
begin
  if exists (
    select 1
    from public.notifications n
    join public.profiles p on p.id=n.recipient_id
    where p.email in ('e2e-admin@buddyclass.invalid','e2e-student@buddyclass.invalid')
  )
    or exists (select 1 from public.classes where id = 'e1000000-0000-4000-8000-000000000001')
    or exists (select 1 from public.courses where id = 'e1000000-0000-4000-8000-000000000003')
    or exists (select 1 from public.charges where id::text like 'e1000000-0000-4000-8000-00000000001%')
    or exists (select 1 from public.activities where id in (
      'e1000000-0000-4000-8000-000000000007',
      'e1000000-0000-4000-8000-000000000008'
    )) then
    raise exception 'E2E fixture cleanup left one or more fixture records behind.';
  end if;
end;
$verify$;

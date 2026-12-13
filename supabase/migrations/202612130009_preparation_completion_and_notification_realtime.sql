-- Mark preparation completion atomically when a student submits a preparation activity.
-- This reuses existing enrollments and student_preparations; no student profile is duplicated.

create or replace function public.mark_preparation_complete_after_submission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_activity_type text;
  v_unit_id uuid;
begin
  select a.activity_type, uv.unit_id
    into v_activity_type, v_unit_id
  from public.activities a
  join public.unit_versions uv on uv.id = a.unit_version_id
  where a.id = new.activity_id;

  if v_activity_type = 'preparation' and v_unit_id is not null then
    insert into public.student_preparations (enrollment_id, unit_id, completed_at)
    values (new.enrollment_id, v_unit_id, now())
    on conflict (enrollment_id, unit_id)
    do update set completed_at = coalesce(student_preparations.completed_at, excluded.completed_at);
  end if;

  return new;
end;
$$;

drop trigger if exists student_preparation_completed_after_response on public.student_responses;
create trigger student_preparation_completed_after_response
after insert on public.student_responses
for each row execute function public.mark_preparation_complete_after_submission();

-- Enable push-style notification delivery in clients that subscribe to Supabase Realtime.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'notifications'
     ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

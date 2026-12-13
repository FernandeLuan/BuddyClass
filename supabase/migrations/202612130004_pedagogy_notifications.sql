-- Pedagogical activity metadata and automatic student notification after a teacher publishes an evaluation.
alter table public.activities
  add column if not exists activity_type text not null default 'translation'
    check (activity_type in ('word_bank','translation','sentence_building','question_answer','listening','conversation','review')),
  add column if not exists content jsonb not null default '{}'::jsonb,
  add column if not exists expected_answer jsonb not null default '{}'::jsonb;

create index if not exists student_responses_activity_submitted_idx
  on public.student_responses(activity_id, submitted_at desc);
create index if not exists evaluation_attempts_response_created_idx
  on public.evaluation_attempts(response_id, created_at desc);

grant select, insert, update, delete on public.activities to authenticated;
grant select, insert on public.evaluation_attempts to authenticated;

create or replace function public.notify_student_after_evaluation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student_id uuid;
  v_activity_title text;
begin
  select e.student_id, a.title
    into v_student_id, v_activity_title
  from public.student_responses r
  join public.enrollments e on e.id = r.enrollment_id
  join public.activities a on a.id = r.activity_id
  where r.id = new.response_id;

  if v_student_id is not null then
    insert into public.notifications(recipient_id, title, body, notification_type)
    values (
      v_student_id,
      'Atividade corrigida',
      'Sua atividade "' || coalesce(v_activity_title, 'Atividade') || '" foi corrigida. Abra para ver o feedback do professor.',
      'activity_evaluated'
    );
  end if;
  return new;
end;
$$;

drop trigger if exists evaluation_attempts_notify_student on public.evaluation_attempts;
create trigger evaluation_attempts_notify_student
  after insert on public.evaluation_attempts
  for each row execute function public.notify_student_after_evaluation();

-- Keep evaluation publication under teacher control; students can only read their own evaluations.
revoke update, delete on public.evaluation_attempts from authenticated;

-- Activity category values cover both pedagogical purpose and the format chosen in the teacher builder.
alter table public.activities drop constraint if exists activities_activity_type_check;
alter table public.activities
  add constraint activities_activity_type_check
  check (activity_type in (
    'preparation','practice','assessment',
    'word_bank','translation','sentence_building','question_answer',
    'listening','conversation','review'
  ));

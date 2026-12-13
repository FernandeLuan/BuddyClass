-- Support the teacher correction queue's newest-first, bounded response lookup.
-- Keep the identifier as a stable tie-breaker for deterministic pagination.
create index if not exists student_responses_submitted_at_id_idx
  on public.student_responses (submitted_at desc, id desc);

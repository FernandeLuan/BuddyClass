-- Use a valid pedagogical phase as the default for legacy or direct inserts.
alter table public.activities
  alter column activity_phase set default 'preparation';

-- Recurrence rules are teacher-managed; RLS continues to restrict rows to administrators.
grant select, insert, update, delete on public.recurrence_rules to authenticated;
create index if not exists recurrence_rules_class_active_idx
  on public.recurrence_rules(class_id, active, weekday);

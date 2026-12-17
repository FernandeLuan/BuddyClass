-- The Supabase platform defaults grant non-DML table privileges to API roles.
-- RLS does not protect TRUNCATE, and application sessions do not need DDL-style
-- table privileges. Preserve row-level CRUD grants; remove only elevated table
-- privileges from public API roles on existing and future public tables.

revoke truncate, references, trigger, maintain
  on all tables in schema public
  from anon, authenticated;

alter default privileges for role postgres in schema public
  revoke truncate, references, trigger, maintain on tables
  from anon, authenticated;

alter default privileges for role supabase_admin in schema public
  revoke truncate, references, trigger, maintain on tables
  from anon, authenticated;

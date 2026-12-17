-- The Supabase platform defaults grant non-DML table privileges to API roles.
-- RLS does not protect TRUNCATE, and application sessions do not need DDL-style
-- table privileges. Preserve row-level CRUD grants; remove only elevated table
-- privileges from existing public tables and future tables owned by postgres.
--
-- All current application tables are owned by postgres. Supabase-managed
-- objects created by supabase_admin keep platform-managed defaults; changing
-- those defaults is not permitted to the project migration role.

revoke truncate, references, trigger, maintain
  on all tables in schema public
  from anon, authenticated;

alter default privileges for role postgres in schema public
  revoke truncate, references, trigger, maintain on tables
  from anon, authenticated;

-- Buddy Class: foundational schema (initial migration)
-- Apply only to the dedicated Buddy Class Supabase project.
-- All timestamps are stored as timestamptz; recurrence timezone is explicit.

create extension if not exists pgcrypto;

do $enum_guard$ begin
  create type public.app_role as enum ('admin', 'student');
exception
  when duplicate_object then null;
end $enum_guard$;
do $enum_guard$ begin
  create type public.class_status as enum ('planned', 'active', 'paused', 'ended');
exception
  when duplicate_object then null;
end $enum_guard$;
do $enum_guard$ begin
  create type public.enrollment_status as enum ('active', 'completed', 'withdrawn', 'inactive');
exception
  when duplicate_object then null;
end $enum_guard$;
do $enum_guard$ begin
  create type public.session_status as enum ('scheduled', 'completed', 'canceled');
exception
  when duplicate_object then null;
end $enum_guard$;
do $enum_guard$ begin
  create type public.charge_status as enum ('pending', 'paid', 'canceled');
exception
  when duplicate_object then null;
end $enum_guard$;
do $enum_guard$ begin
  create type public.billing_frequency as enum ('weekly', 'biweekly', 'monthly', 'custom');
exception
  when duplicate_object then null;
end $enum_guard$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 160),
  email text not null,
  phone text,
  avatar_url text,
  role public.app_role not null default 'student',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.student_profiles (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  account_status text not null default 'active' check (account_status in ('invited','active','inactive')),
  entry_date date not null default current_date
);

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  description text,
  status public.class_status not null default 'planned',
  meet_url text,
  start_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id),
  student_id uuid not null references public.student_profiles(profile_id),
  status public.enrollment_status not null default 'active',
  enrolled_at timestamptz not null default now(),
  ended_at timestamptz,
  unique (class_id, student_id)
);

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  language_code text not null default 'en',
  created_at timestamptz not null default now()
);

create table if not exists public.modules (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id),
  title text not null,
  position integer not null check (position > 0),
  archived_at timestamptz,
  unique (course_id, position)
);

create table if not exists public.units (
  id uuid primary key default gen_random_uuid(),
  module_id uuid not null references public.modules(id),
  title text not null,
  position integer not null check (position > 0),
  current_version_id uuid,
  archived_at timestamptz,
  unique (module_id, position)
);

create table if not exists public.unit_versions (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units(id),
  version_number integer not null check (version_number > 0),
  change_note text,
  published_at timestamptz not null default now(),
  unique (unit_id, version_number),
  unique (id, unit_id)
);

do $constraint_guard$ begin
  alter table public.units
    add constraint units_current_version_fk
    foreign key (current_version_id, id)
  references public.unit_versions(id, unit_id)
    deferrable initially deferred;
exception
  when duplicate_object then null;
end $constraint_guard$;

create table if not exists public.unit_sections (
  id uuid primary key default gen_random_uuid(),
  unit_version_id uuid not null references public.unit_versions(id),
  section_type text not null check (section_type in ('preparation','lesson','activity')),
  title text not null,
  body jsonb not null default '{}'::jsonb,
  position integer not null check (position > 0),
  unique (unit_version_id, section_type, position)
);

create table if not exists public.learning_materials (
  id uuid primary key default gen_random_uuid(),
  unit_section_id uuid not null references public.unit_sections(id) on delete cascade,
  title text not null,
  material_type text not null check (material_type in ('image','video','document','link')),
  external_url text not null check (external_url ~ '^https://'),
  position integer not null default 1
);

create table if not exists public.class_modules (
  class_id uuid not null references public.classes(id),
  module_id uuid not null references public.modules(id),
  position integer not null check (position > 0),
  primary key (class_id, module_id),
  unique (class_id, position)
);

create table if not exists public.recurrence_rules (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id),
  weekday smallint not null check (weekday between 0 and 6),
  local_time time not null,
  duration_minutes integer not null check (duration_minutes between 15 and 240),
  timezone text not null default 'America/Sao_Paulo',
  starts_on date not null,
  ends_on date,
  meet_url text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);

create table if not exists public.class_sessions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id),
  recurrence_rule_id uuid references public.recurrence_rules(id),
  starts_at timestamptz not null,
  duration_minutes integer not null check (duration_minutes between 15 and 240),
  timezone text not null default 'America/Sao_Paulo',
  meet_url text,
  status public.session_status not null default 'scheduled',
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists class_sessions_class_starts_idx on public.class_sessions(class_id, starts_at);
create index if not exists enrollments_student_status_idx on public.enrollments(student_id, status);

create table if not exists public.unit_releases (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id),
  unit_id uuid not null references public.units(id),
  source_session_id uuid references public.class_sessions(id),
  released_at timestamptz not null default now(),
  unique (class_id, unit_id)
);

create table if not exists public.student_preparations (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.enrollments(id),
  unit_id uuid not null references public.units(id),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (enrollment_id, unit_id)
);

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  unit_version_id uuid not null references public.unit_versions(id),
  title text not null,
  instructions text not null,
  position integer not null default 1,
  active boolean not null default true
);

create table if not exists public.student_responses (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.enrollments(id),
  activity_id uuid not null references public.activities(id),
  response_text text not null check (char_length(response_text) <= 12000),
  attempt_number smallint not null check (attempt_number between 1 and 3),
  submitted_at timestamptz not null default now(),
  unique (enrollment_id, activity_id, attempt_number)
);

create table if not exists public.evaluation_attempts (
  id uuid primary key default gen_random_uuid(),
  response_id uuid not null references public.student_responses(id),
  result text not null check (result in ('correct','almost','review')),
  feedback text not null,
  evaluator text not null default 'teacher' check (evaluator in ('teacher','ai')),
  created_at timestamptz not null default now()
);

create table if not exists public.help_requests (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.enrollments(id),
  unit_id uuid references public.units(id),
  message text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table if not exists public.billing_profiles (
  student_id uuid primary key references public.student_profiles(profile_id),
  amount numeric(12,2) not null check (amount >= 0),
  currency char(3) not null,
  due_day smallint check (due_day between 1 and 31),
  payment_instructions text,
  active boolean not null default true
);

create table if not exists public.billing_schedules (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.student_profiles(profile_id),
  amount numeric(12,2) not null check (amount >= 0),
  currency char(3) not null,
  frequency public.billing_frequency not null,
  custom_interval_days integer,
  next_due_date date not null,
  active boolean not null default true,
  check ((frequency = 'custom' and custom_interval_days between 1 and 365) or (frequency <> 'custom' and custom_interval_days is null))
);

create table if not exists public.charges (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.student_profiles(profile_id),
  schedule_id uuid references public.billing_schedules(id),
  amount numeric(12,2) not null check (amount >= 0),
  currency char(3) not null,
  due_date date not null,
  status public.charge_status not null default 'pending',
  created_at timestamptz not null default now()
);

create table if not exists public.payment_records (
  id uuid primary key default gen_random_uuid(),
  charge_id uuid not null unique references public.charges(id),
  amount numeric(12,2) not null check (amount >= 0),
  confirmed_by uuid not null references public.profiles(id),
  paid_at timestamptz not null default now(),
  note text
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id),
  title text not null,
  body text not null,
  notification_type text not null,
  is_read boolean not null default false,
  is_completed boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists notifications_recipient_created_idx on public.notifications(recipient_id, created_at desc);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- New identities are students by default. Admin promotion must be performed
-- manually by a trusted project owner through the SQL editor.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email, role)
  values (
    new.id,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)),
    coalesce(new.email, ''),
    'student'
  );
  insert into public.student_profiles (profile_id) values (new.id);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin'
  );
$$;

create or replace function public.is_active_student()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    join public.student_profiles sp on sp.profile_id = p.id
    where p.id = (select auth.uid())
      and p.role = 'student'
      and sp.account_status = 'active'
  );
$$;

-- Enable RLS on every exposed application table.
alter table public.profiles enable row level security;
alter table public.student_profiles enable row level security;
alter table public.classes enable row level security;
alter table public.enrollments enable row level security;
alter table public.courses enable row level security;
alter table public.modules enable row level security;
alter table public.units enable row level security;
alter table public.unit_versions enable row level security;
alter table public.unit_sections enable row level security;
alter table public.learning_materials enable row level security;
alter table public.class_modules enable row level security;
alter table public.recurrence_rules enable row level security;
alter table public.class_sessions enable row level security;
alter table public.unit_releases enable row level security;
alter table public.student_preparations enable row level security;
alter table public.activities enable row level security;
alter table public.student_responses enable row level security;
alter table public.evaluation_attempts enable row level security;
alter table public.help_requests enable row level security;
alter table public.billing_profiles enable row level security;
alter table public.billing_schedules enable row level security;
alter table public.charges enable row level security;
alter table public.payment_records enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

-- Profiles: users can read/update their own basic profile; admin can manage all.
drop policy if exists "profiles_read_self_or_admin" on public.profiles;
create policy "profiles_read_self_or_admin" on public.profiles
for select to authenticated
using (id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "profiles_update_self_or_admin" on public.profiles;
create policy "profiles_update_self_or_admin" on public.profiles
for update to authenticated
using (id = (select auth.uid()) or (select public.is_admin()))
with check (
  (id = (select auth.uid()) and role = 'student')
  or (select public.is_admin())
);
drop policy if exists "profiles_admin_insert" on public.profiles;
create policy "profiles_admin_insert" on public.profiles
for insert to authenticated with check ((select public.is_admin()));

drop policy if exists "student_profiles_self_or_admin" on public.student_profiles;
create policy "student_profiles_self_or_admin" on public.student_profiles
for select to authenticated
using (profile_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "student_profiles_admin_manage" on public.student_profiles;
create policy "student_profiles_admin_manage" on public.student_profiles
for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

drop policy if exists "classes_admin_all_student_enrolled_read" on public.classes;
create policy "classes_admin_all_student_enrolled_read" on public.classes
for select to authenticated
using (
  (select public.is_admin())
  or exists (
    select 1 from public.enrollments e
    where e.class_id = classes.id
      and e.student_id = (select auth.uid())
      and e.status = 'active'
  )
);
drop policy if exists "classes_admin_manage" on public.classes;
create policy "classes_admin_manage" on public.classes
for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

drop policy if exists "enrollments_student_own_read" on public.enrollments;
create policy "enrollments_student_own_read" on public.enrollments
for select to authenticated
using (student_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "enrollments_admin_manage" on public.enrollments;
create policy "enrollments_admin_manage" on public.enrollments
for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

-- Course library is readable by active students; only admin can mutate it.
drop policy if exists "courses_read_authenticated" on public.courses;
create policy "courses_read_authenticated" on public.courses
for select to authenticated using ((select public.is_active_student()) or (select public.is_admin()));
drop policy if exists "courses_admin_manage" on public.courses;
create policy "courses_admin_manage" on public.courses
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "modules_read_authenticated" on public.modules;
create policy "modules_read_authenticated" on public.modules
for select to authenticated using ((select public.is_active_student()) or (select public.is_admin()));
drop policy if exists "modules_admin_manage" on public.modules;
create policy "modules_admin_manage" on public.modules
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "units_read_authenticated" on public.units;
create policy "units_read_authenticated" on public.units
for select to authenticated using ((select public.is_active_student()) or (select public.is_admin()));
drop policy if exists "units_admin_manage" on public.units;
create policy "units_admin_manage" on public.units
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "unit_versions_read_authenticated" on public.unit_versions;
create policy "unit_versions_read_authenticated" on public.unit_versions
for select to authenticated using ((select public.is_active_student()) or (select public.is_admin()));
drop policy if exists "unit_versions_admin_manage" on public.unit_versions;
create policy "unit_versions_admin_manage" on public.unit_versions
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "unit_sections_read_authenticated" on public.unit_sections;
create policy "unit_sections_read_authenticated" on public.unit_sections
for select to authenticated using ((select public.is_active_student()) or (select public.is_admin()));
drop policy if exists "unit_sections_admin_manage" on public.unit_sections;
create policy "unit_sections_admin_manage" on public.unit_sections
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "learning_materials_read_authenticated" on public.learning_materials;
create policy "learning_materials_read_authenticated" on public.learning_materials
for select to authenticated using ((select public.is_active_student()) or (select public.is_admin()));
drop policy if exists "learning_materials_admin_manage" on public.learning_materials;
create policy "learning_materials_admin_manage" on public.learning_materials
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "class_modules_read_enrolled" on public.class_modules;
create policy "class_modules_read_enrolled" on public.class_modules
for select to authenticated using (
  (select public.is_admin()) or exists (
    select 1 from public.enrollments e
    where e.class_id = class_modules.class_id
      and e.student_id = (select auth.uid())
      and e.status = 'active'
  )
);
drop policy if exists "class_modules_admin_manage" on public.class_modules;
create policy "class_modules_admin_manage" on public.class_modules
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "recurrence_rules_admin_only" on public.recurrence_rules;
create policy "recurrence_rules_admin_only" on public.recurrence_rules
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "class_sessions_read_enrolled" on public.class_sessions;
create policy "class_sessions_read_enrolled" on public.class_sessions
for select to authenticated using (
  (select public.is_admin()) or exists (
    select 1 from public.enrollments e
    where e.class_id = class_sessions.class_id
      and e.student_id = (select auth.uid())
      and e.status = 'active'
  )
);
drop policy if exists "class_sessions_admin_manage" on public.class_sessions;
create policy "class_sessions_admin_manage" on public.class_sessions
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "unit_releases_read_enrolled" on public.unit_releases;
create policy "unit_releases_read_enrolled" on public.unit_releases
for select to authenticated using (
  (select public.is_admin()) or exists (
    select 1 from public.enrollments e
    where e.class_id = unit_releases.class_id
      and e.student_id = (select auth.uid())
      and e.status = 'active'
  )
);
drop policy if exists "unit_releases_admin_manage" on public.unit_releases;
create policy "unit_releases_admin_manage" on public.unit_releases
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "student_preparations_own_or_admin" on public.student_preparations;
create policy "student_preparations_own_or_admin" on public.student_preparations
for select to authenticated using (
  (select public.is_admin()) or exists (
    select 1 from public.enrollments e
    where e.id = student_preparations.enrollment_id and e.student_id = (select auth.uid())
  )
);
drop policy if exists "student_preparations_admin_manage" on public.student_preparations;
create policy "student_preparations_admin_manage" on public.student_preparations
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "activities_read_authenticated" on public.activities;
create policy "activities_read_authenticated" on public.activities
for select to authenticated using ((select public.is_active_student()) or (select public.is_admin()));
drop policy if exists "activities_admin_manage" on public.activities;
create policy "activities_admin_manage" on public.activities
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "student_responses_own_or_admin_read" on public.student_responses;
create policy "student_responses_own_or_admin_read" on public.student_responses
for select to authenticated using (
  (select public.is_admin()) or exists (
    select 1 from public.enrollments e
    where e.id = student_responses.enrollment_id and e.student_id = (select auth.uid())
  )
);
drop policy if exists "student_responses_admin_manage" on public.student_responses;
create policy "student_responses_admin_manage" on public.student_responses
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "evaluation_attempts_own_or_admin_read" on public.evaluation_attempts;
create policy "evaluation_attempts_own_or_admin_read" on public.evaluation_attempts
for select to authenticated using (
  (select public.is_admin()) or exists (
    select 1 from public.student_responses r
    join public.enrollments e on e.id = r.enrollment_id
    where r.id = evaluation_attempts.response_id and e.student_id = (select auth.uid())
  )
);
drop policy if exists "evaluation_attempts_admin_manage" on public.evaluation_attempts;
create policy "evaluation_attempts_admin_manage" on public.evaluation_attempts
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "help_requests_own_or_admin_read" on public.help_requests;
create policy "help_requests_own_or_admin_read" on public.help_requests
for select to authenticated using (
  (select public.is_admin()) or exists (
    select 1 from public.enrollments e
    where e.id = help_requests.enrollment_id and e.student_id = (select auth.uid())
  )
);
drop policy if exists "help_requests_admin_manage" on public.help_requests;
create policy "help_requests_admin_manage" on public.help_requests
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "billing_profiles_own_or_admin_read" on public.billing_profiles;
create policy "billing_profiles_own_or_admin_read" on public.billing_profiles
for select to authenticated using (student_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "billing_profiles_admin_manage" on public.billing_profiles;
create policy "billing_profiles_admin_manage" on public.billing_profiles
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "billing_schedules_own_or_admin_read" on public.billing_schedules;
create policy "billing_schedules_own_or_admin_read" on public.billing_schedules
for select to authenticated using (student_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "billing_schedules_admin_manage" on public.billing_schedules;
create policy "billing_schedules_admin_manage" on public.billing_schedules
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "charges_own_or_admin_read" on public.charges;
create policy "charges_own_or_admin_read" on public.charges
for select to authenticated using (student_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "charges_admin_manage" on public.charges;
create policy "charges_admin_manage" on public.charges
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "payment_records_own_or_admin_read" on public.payment_records;
create policy "payment_records_own_or_admin_read" on public.payment_records
for select to authenticated using (
  (select public.is_admin()) or exists (
    select 1 from public.charges c
    where c.id = payment_records.charge_id and c.student_id = (select auth.uid())
  )
);
drop policy if exists "payment_records_admin_manage" on public.payment_records;
create policy "payment_records_admin_manage" on public.payment_records
for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists "notifications_own_or_admin_read" on public.notifications;
create policy "notifications_own_or_admin_read" on public.notifications
for select to authenticated using (recipient_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "notifications_own_update" on public.notifications;
create policy "notifications_own_update" on public.notifications
for update to authenticated using (recipient_id = (select auth.uid()) or (select public.is_admin()))
with check (recipient_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "notifications_admin_insert" on public.notifications;
create policy "notifications_admin_insert" on public.notifications
for insert to authenticated with check ((select public.is_admin()));

drop policy if exists "audit_logs_admin_read" on public.audit_logs;
create policy "audit_logs_admin_read" on public.audit_logs
for select to authenticated using ((select public.is_admin()));
drop policy if exists "audit_logs_admin_insert" on public.audit_logs;
create policy "audit_logs_admin_insert" on public.audit_logs
for insert to authenticated with check ((select public.is_admin()));

-- Explicitly document that authenticated users cannot promote themselves.
revoke update (role) on public.profiles from authenticated;

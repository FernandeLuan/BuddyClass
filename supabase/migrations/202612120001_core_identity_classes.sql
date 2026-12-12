-- Buddy Class: identity, student profiles, classes and enrollments.
-- Apply in Supabase SQL Editor after reviewing. This migration is committed but is not
-- applied to the remote project automatically by GitHub.

create extension if not exists pgcrypto;

create type public.app_role as enum ('admin', 'student');
create type public.student_account_status as enum ('invited', 'active', 'inactive');
create type public.enrollment_status as enum ('active', 'completed', 'withdrawn', 'inactive');
create type public.class_status as enum ('planned', 'active', 'paused', 'ended');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(trim(full_name)) between 2 and 120),
  email text not null,
  phone text,
  avatar_url text,
  role public.app_role not null default 'student',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index profiles_email_lower_uidx on public.profiles (lower(email));

create table public.student_profiles (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  account_status public.student_account_status not null default 'invited',
  entry_date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  description text,
  status public.class_status not null default 'planned',
  meet_url text,
  start_date date,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint classes_meet_url_https check (meet_url is null or meet_url ~ '^https://')
);

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete restrict,
  student_id uuid not null references public.student_profiles(profile_id) on delete restrict,
  status public.enrollment_status not null default 'active',
  enrolled_at timestamptz not null default now(),
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  unique (class_id, student_id)
);

create index enrollments_student_status_idx on public.enrollments(student_id, status);
create index enrollments_class_status_idx on public.enrollments(class_id, status);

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

create or replace function public.is_enrolled_in(target_class uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.enrollments e
    join public.student_profiles sp on sp.profile_id = e.student_id
    where e.class_id = target_class
      and e.student_id = (select auth.uid())
      and e.status = 'active'
      and sp.account_status = 'active'
  );
$$;

-- New Auth users get a student profile by default. Admin provisioning is a separate,
-- privileged operation and must never be inferred from user-controlled metadata.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  resolved_name text;
begin
  resolved_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Novo aluno'
  );

  insert into public.profiles (id, full_name, email, role)
  values (new.id, resolved_name, coalesce(new.email, ''), 'student')
  on conflict (id) do nothing;

  insert into public.student_profiles (profile_id, account_status)
  values (new.id, 'invited')
  on conflict (profile_id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_auth_user();

alter table public.profiles enable row level security;
alter table public.student_profiles enable row level security;
alter table public.classes enable row level security;
alter table public.enrollments enable row level security;

-- Profiles: admins can manage all; a user can read their own profile.
create policy profiles_select_self_or_admin on public.profiles
for select to authenticated
using (id = (select auth.uid()) or (select public.is_admin()));

-- Profile updates cannot change role or email. A trigger enforces immutable identity fields.
create policy profiles_update_self_or_admin on public.profiles
for update to authenticated
using (id = (select auth.uid()) or (select public.is_admin()))
with check (id = (select auth.uid()) or (select public.is_admin()));

create or replace function public.protect_profile_privileges()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not (select public.is_admin()) then
    if new.role is distinct from old.role then
      raise exception 'Only an administrator can change a role';
    end if;
    if new.email is distinct from old.email then
      raise exception 'Email changes must be handled by the authentication flow';
    end if;
  end if;
  return new;
end;
$$;

create trigger protect_profile_privileges_before_update
before update on public.profiles
for each row execute procedure public.protect_profile_privileges();

create policy student_profiles_select_self_or_admin on public.student_profiles
for select to authenticated
using (profile_id = (select auth.uid()) or (select public.is_admin()));

create policy student_profiles_admin_all on public.student_profiles
for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy classes_admin_all on public.classes
for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy classes_student_read_enrolled on public.classes
for select to authenticated
using ((select public.is_active_student()) and (select public.is_enrolled_in(id)));

create policy enrollments_admin_all on public.enrollments
for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

create policy enrollments_student_read_own on public.enrollments
for select to authenticated
using (student_id = (select auth.uid()) and (select public.is_active_student()));

revoke all on public.profiles, public.student_profiles, public.classes, public.enrollments from anon;
grant select, update on public.profiles to authenticated;
grant select on public.student_profiles to authenticated;
grant select on public.classes to authenticated;
grant select on public.enrollments to authenticated;
grant insert, update, delete on public.student_profiles, public.classes, public.enrollments to authenticated;

-- Required first-admin bootstrap (run manually in the SQL editor after creating the
-- owner account; replace the UUID with the intended auth.users id):
-- update public.profiles set role = 'admin' where id = '<AUTH_USER_UUID>';

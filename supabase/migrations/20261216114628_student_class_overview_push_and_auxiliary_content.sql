-- Student-facing class overview, teacher-managed auxiliary lesson link and web-push subscriptions.

alter table public.classes
  add column if not exists auxiliary_content_title text,
  add column if not exists auxiliary_content_url text;

do $constraint$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'classes_auxiliary_content_https_check'
      and conrelid = 'public.classes'::regclass
  ) then
    alter table public.classes
      add constraint classes_auxiliary_content_https_check
      check (auxiliary_content_url is null or auxiliary_content_url ~ '^https://');
  end if;
end
$constraint$;

comment on column public.classes.auxiliary_content_title
  is 'Teacher-provided title for the auxiliary lesson material link shown to active students in the class.';
comment on column public.classes.auxiliary_content_url
  is 'HTTPS link to the auxiliary lesson content made available to active students in this class.';

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null check (endpoint ~ '^https://'),
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

create index if not exists push_subscriptions_user_idx
  on public.push_subscriptions(user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists push_subscriptions_owner_manage on public.push_subscriptions;
create policy push_subscriptions_owner_manage
  on public.push_subscriptions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

revoke all on table public.push_subscriptions from anon;
grant select, insert, update, delete on table public.push_subscriptions to authenticated;
grant select, insert, update, delete on table public.push_subscriptions to service_role;

create or replace function public.get_student_class_overview()
returns table (
  class_id uuid,
  class_name text,
  class_description text,
  meet_url text,
  auxiliary_content_title text,
  auxiliary_content_url text,
  classmates jsonb,
  upcoming_sessions jsonb
)
language sql
stable
security definer
set search_path = ''
as $function$
  select
    c.id,
    c.name,
    c.description,
    c.meet_url,
    c.auxiliary_content_title,
    c.auxiliary_content_url,
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'full_name', p.full_name,
          'is_self', p.id = (select auth.uid())
        )
        order by p.full_name
      )
      from public.enrollments roster
      join public.profiles p on p.id = roster.student_id
      where roster.class_id = c.id
        and roster.status = 'active'
    ), '[]'::jsonb),
    coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', sessions.id,
          'starts_at', sessions.starts_at,
          'duration_minutes', sessions.duration_minutes,
          'meet_url', sessions.meet_url
        )
        order by sessions.starts_at
      )
      from (
        select
          cs.id,
          cs.starts_at,
          cs.duration_minutes,
          coalesce(cs.meet_url, c.meet_url) as meet_url
        from public.class_sessions cs
        where cs.class_id = c.id
          and cs.status = 'scheduled'
          and cs.starts_at >= now()
        order by cs.starts_at
        limit 12
      ) sessions
    ), '[]'::jsonb)
  from public.classes c
  join public.enrollments own_enrollment
    on own_enrollment.class_id = c.id
   and own_enrollment.student_id = (select auth.uid())
   and own_enrollment.status = 'active'
  where (select auth.uid()) is not null
    and (select public.is_active_student())
  order by c.name;
$function$;

revoke all on function public.get_student_class_overview() from public, anon;
grant execute on function public.get_student_class_overview() to authenticated;

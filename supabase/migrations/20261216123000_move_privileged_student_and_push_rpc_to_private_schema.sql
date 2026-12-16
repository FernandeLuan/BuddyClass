-- Move the two new privileged operations into a non-exposed schema.
-- Public RPCs remain SECURITY INVOKER wrappers; the internal implementations
-- perform their own authentication/ownership checks and run as the function owner.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Student class overview: the internal implementation reads the classmates'
-- public display names and scheduled sessions only for the caller's active class.
create or replace function private.get_student_class_overview()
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

revoke all on function private.get_student_class_overview() from public, anon;
grant execute on function private.get_student_class_overview() to authenticated;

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
security invoker
set search_path = ''
as $function$
  select * from private.get_student_class_overview();
$function$;

revoke all on function public.get_student_class_overview() from public, anon;
grant execute on function public.get_student_class_overview() to authenticated;

-- Push registration: authenticated callers can only transfer the active
-- browser endpoint to their own user ID; raw endpoint keys are not table-readable.
create or replace function private.register_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := (select auth.uid());
  v_id uuid;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_endpoint is null or p_endpoint !~ '^https://' then
    raise exception 'A valid HTTPS push endpoint is required' using errcode = '22023';
  end if;

  if coalesce(length(p_p256dh), 0) < 16 or coalesce(length(p_auth), 0) < 8 then
    raise exception 'Invalid push subscription keys' using errcode = '22023';
  end if;

  delete from public.push_subscriptions
  where endpoint = p_endpoint
    and user_id <> v_user_id;

  insert into public.push_subscriptions (
    user_id, endpoint, p256dh, auth, user_agent, updated_at
  )
  values (
    v_user_id, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 512), now()
  )
  on conflict (user_id, endpoint)
  do update set
    p256dh = excluded.p256dh,
    auth = excluded.auth,
    user_agent = excluded.user_agent,
    updated_at = now()
  returning id into v_id;

  return v_id;
end;
$function$;

revoke all on function private.register_push_subscription(text,text,text,text) from public, anon;
grant execute on function private.register_push_subscription(text,text,text,text) to authenticated;

create or replace function public.register_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default null
)
returns uuid
language sql
security invoker
set search_path = ''
as $function$
  select private.register_push_subscription(p_endpoint,p_p256dh,p_auth,p_user_agent);
$function$;

revoke all on function public.register_push_subscription(text,text,text,text) from public, anon;
grant execute on function public.register_push_subscription(text,text,text,text) to authenticated;

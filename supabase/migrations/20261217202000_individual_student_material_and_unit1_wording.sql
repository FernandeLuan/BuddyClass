-- Store one private post-class Drive link per student.
alter table public.student_profiles
  add column if not exists post_class_material_url text;

do $constraints$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'student_profiles_post_class_material_https_check'
      and conrelid = 'public.student_profiles'::regclass
  ) then
    alter table public.student_profiles
      add constraint student_profiles_post_class_material_https_check
      check (
        post_class_material_url is null
        or (
          char_length(post_class_material_url) <= 2048
          and post_class_material_url ~ '^https://[^[:space:]]+$'
        )
      );
  end if;
end
$constraints$;

comment on column public.student_profiles.post_class_material_url
  is 'Admin-managed HTTPS URL to one student-specific post-class material document. Readable by the student profile owner and admins only.';

-- Stop returning the legacy class-wide material URL to student clients.
-- Keep the existing private SECURITY DEFINER implementation, which owns the
-- enrollment/RLS and session logic. Only narrow the public RPC projection.
drop function if exists public.get_student_class_overview();

create function public.get_student_class_overview()
returns table (
  class_id uuid,
  class_name text,
  class_description text,
  meet_url text,
  classmates jsonb,
  upcoming_sessions jsonb
)
language sql
stable
set search_path = ''
as $function$
  select
    overview.class_id,
    overview.class_name,
    overview.class_description,
    overview.meet_url,
    overview.classmates,
    overview.upcoming_sessions
  from private.get_student_class_overview() overview;
$function$;

revoke all on function public.get_student_class_overview() from public, anon;
grant execute on function public.get_student_class_overview() to authenticated;

-- Update the student name, phone, and individual Drive link atomically.
-- This narrowly scoped SECURITY DEFINER RPC is admin-only, checks the caller
-- before any write, and fixes the search_path. Students never receive direct
-- UPDATE privileges on profiles or student_profiles.
create or replace function public.admin_update_student_profile(
  p_profile_id uuid,
  p_full_name text,
  p_phone text,
  p_post_class_material_url text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_full_name text := btrim(coalesce(p_full_name, ''));
  v_phone text := nullif(btrim(coalesce(p_phone, '')), '');
  v_material_url text := nullif(btrim(coalesce(p_post_class_material_url, '')), '');
begin
  if not public.is_admin() then
    raise exception 'Apenas administradores podem editar o cadastro do aluno.'
      using errcode = '42501';
  end if;

  if char_length(v_full_name) < 2 or char_length(v_full_name) > 160 then
    raise exception 'O nome completo deve ter entre 2 e 160 caracteres.'
      using errcode = '22023';
  end if;

  if v_phone is not null and char_length(v_phone) > 30 then
    raise exception 'O telefone deve ter no máximo 30 caracteres.'
      using errcode = '22023';
  end if;

  if v_material_url is not null and (
    char_length(v_material_url) > 2048
    or v_material_url !~ '^https://[^[:space:]]+$'
  ) then
    raise exception 'O link do material deve ser uma URL HTTPS válida.'
      using errcode = '22023';
  end if;

  update public.profiles
  set full_name = v_full_name,
      phone = v_phone
  where id = p_profile_id
    and role = 'student';

  if not found then
    raise exception 'Aluno não encontrado.'
      using errcode = 'P0002';
  end if;

  update public.student_profiles
  set post_class_material_url = v_material_url
  where profile_id = p_profile_id;

  if not found then
    raise exception 'Perfil do aluno não encontrado.'
      using errcode = 'P0002';
  end if;
end;
$function$;

revoke all on function public.admin_update_student_profile(uuid, text, text, text)
  from public, anon;
grant execute on function public.admin_update_student_profile(uuid, text, text, text)
  to authenticated;

-- Remove the obsolete class-wide material URL from the student RPC
-- response. Old columns stay stored for archival purposes, but are no longer
-- exposed to the student client.
drop function if exists public.get_student_class_overview();

create function public.get_student_class_overview()
returns table (
  class_id uuid,
  class_name text,
  class_description text,
  meet_url text,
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

-- Correct only the four explicitly reviewed prompts in Unit 1.
do $unit_one$
declare
  v_activity_id uuid;
  v_activity_count integer;
  v_updated integer;
begin
  select count(*), (array_agg(a.id))[1]
    into v_activity_count, v_activity_id
  from public.activities a
  join public.modules m on m.id = a.module_id
  join public.courses c on c.id = m.course_id
  where a.title = 'Unit 1 — Practice: Food & Drinks'
    and m.position = 1
    and c.name = 'Ingles';

  if v_activity_count = 0 then
    raise notice 'Skipping Unit 1 wording update: English course content is not seeded in this environment.';
    return;
  end if;

  if v_activity_count <> 1 then
    raise exception 'Expected exactly one Unit 1 Food & Drinks activity; found %.', v_activity_count;
  end if;

  update public.activity_items ai
  set prompt = case ai.position
        when 9 then 'Complete: I _____ a glass of milk.'
        when 10 then 'Choose the correct sentence.'
        else ai.prompt
      end,
      context = case ai.position
        when 3 then 'Complete with the correct verb.'
        when 5 then 'Answer in English.'
        when 9 then 'Use the correct verb.'
        else ai.context
      end
  where ai.activity_id = v_activity_id
    and ai.position in (3, 5, 9, 10);

  get diagnostics v_updated = row_count;
  if v_updated <> 4 then
    raise exception 'Expected to update four Unit 1 questions; updated %.', v_updated;
  end if;
end
$unit_one$;

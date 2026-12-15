-- Manage a class's recurring weekly timetable atomically.
-- The teacher can select multiple weekdays in one operation. Each weekday gets
-- its own rule and its own pre-generated sessions for the selected term.

create or replace function public.create_class_weekly_schedule(
  p_class_id uuid,
  p_weekdays smallint[],
  p_local_time time,
  p_duration_minutes integer,
  p_starts_on date,
  p_ends_on date,
  p_meet_url text default null
)
returns table (rules_created integer, sessions_created integer)
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_weekday smallint;
  v_unique_weekdays integer;
  v_rule_id uuid;
  v_class_meet_url text;
  v_class_status text;
  v_occurrence_count integer;
  v_inserted integer;
  v_rules_created integer := 0;
  v_sessions_created integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Somente o administrador pode configurar horários de turma.'
      using errcode = '42501';
  end if;

  if p_class_id is null then
    raise exception 'Selecione uma turma.' using errcode = '22023';
  end if;

  if p_weekdays is null or cardinality(p_weekdays) = 0 then
    raise exception 'Selecione pelo menos um dia da semana.' using errcode = '22023';
  end if;

  if exists (select 1 from unnest(p_weekdays) as days(weekday) where days.weekday < 0 or days.weekday > 6) then
    raise exception 'Os dias da semana devem estar entre 0 e 6.' using errcode = '22023';
  end if;

  select count(distinct days.weekday)::integer
    into v_unique_weekdays
  from unnest(p_weekdays) as days(weekday);

  if v_unique_weekdays <> cardinality(p_weekdays) then
    raise exception 'Não repita o mesmo dia da semana.' using errcode = '22023';
  end if;

  if p_local_time is null then
    raise exception 'Informe o horário da aula.' using errcode = '22023';
  end if;

  if p_duration_minutes is null or p_duration_minutes < 15 or p_duration_minutes > 240 then
    raise exception 'A duração deve estar entre 15 e 240 minutos.' using errcode = '22023';
  end if;

  if p_starts_on is null or p_ends_on is null or p_ends_on < p_starts_on then
    raise exception 'Informe um período válido para os horários.' using errcode = '22023';
  end if;

  select c.meet_url, c.status::text
    into v_class_meet_url, v_class_status
  from public.classes c
  where c.id = p_class_id;

  if not found then
    raise exception 'A turma selecionada não foi encontrada.' using errcode = 'P0002';
  end if;

  if v_class_status = 'ended' then
    raise exception 'Não é possível agendar aulas em uma turma encerrada.' using errcode = '22023';
  end if;

  for v_weekday in
    select days.weekday
    from unnest(p_weekdays) as days(weekday)
    order by days.weekday
  loop
    select count(*)::integer
      into v_occurrence_count
    from generate_series(p_starts_on::timestamp, p_ends_on::timestamp, interval '1 day') as days(day_start)
    where extract(dow from days.day_start)::smallint = v_weekday;

    if v_occurrence_count = 0 then
      raise exception 'O período selecionado não contém o dia escolhido.' using errcode = '22023';
    end if;

    if v_occurrence_count > 52 then
      raise exception 'Cada dia selecionado pode gerar no máximo 52 encontros.' using errcode = '22023';
    end if;

    if exists (
      select 1
      from public.recurrence_rules rr
      where rr.class_id = p_class_id
        and rr.active
        and rr.weekday = v_weekday
        and extract(epoch from rr.local_time) < extract(epoch from p_local_time) + (p_duration_minutes * 60)
        and extract(epoch from p_local_time) < extract(epoch from rr.local_time) + (rr.duration_minutes * 60)
        and (rr.ends_on is null or rr.ends_on >= p_starts_on)
        and rr.starts_on <= p_ends_on
    ) then
      raise exception 'Já existe uma aula recorrente sobreposta neste dia e neste horário para a turma.'
        using errcode = '23505';
    end if;

    insert into public.recurrence_rules (
      class_id, weekday, local_time, duration_minutes, timezone,
      starts_on, ends_on, meet_url, active
    )
    values (
      p_class_id, v_weekday, p_local_time, p_duration_minutes,
      'America/Sao_Paulo', p_starts_on, p_ends_on,
      coalesce(nullif(trim(p_meet_url), ''), v_class_meet_url), true
    )
    returning id into v_rule_id;

    v_rules_created := v_rules_created + 1;

    insert into public.class_sessions (
      class_id, recurrence_rule_id, starts_at, duration_minutes,
      timezone, meet_url, status
    )
    select
      p_class_id,
      v_rule_id,
      ((days.day_start::date + p_local_time) at time zone 'America/Sao_Paulo'),
      p_duration_minutes,
      'America/Sao_Paulo',
      coalesce(nullif(trim(p_meet_url), ''), v_class_meet_url),
      'scheduled'
    from generate_series(p_starts_on::timestamp, p_ends_on::timestamp, interval '1 day') as days(day_start)
    where extract(dow from days.day_start)::smallint = v_weekday;

    get diagnostics v_inserted = row_count;
    v_sessions_created := v_sessions_created + v_inserted;
  end loop;

  return query select v_rules_created, v_sessions_created;
end;
$$;

create or replace function public.cancel_class_recurrence(p_rule_id uuid)
returns integer
language plpgsql
security invoker
set search_path = pg_catalog, public
as $$
declare
  v_rule_id uuid;
  v_canceled integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Somente o administrador pode remover horários de turma.'
      using errcode = '42501';
  end if;

  update public.recurrence_rules
  set active = false
  where id = p_rule_id
    and active = true
  returning id into v_rule_id;

  if not found then
    return 0;
  end if;

  update public.class_sessions
  set status = 'canceled'
  where recurrence_rule_id = v_rule_id
    and status = 'scheduled'
    and starts_at >= now();

  get diagnostics v_canceled = row_count;
  return v_canceled;
end;
$$;

revoke all on function public.create_class_weekly_schedule(uuid, smallint[], time, integer, date, date, text) from public, anon;
grant execute on function public.create_class_weekly_schedule(uuid, smallint[], time, integer, date, date, text) to authenticated;

revoke all on function public.cancel_class_recurrence(uuid) from public, anon;
grant execute on function public.cancel_class_recurrence(uuid) to authenticated;

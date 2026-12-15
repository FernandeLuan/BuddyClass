-- Safe editing for unpaid finance entries and recurring class schedules.
-- Paid charges, payment records, completed sessions, and past sessions stay immutable.

begin;

create or replace function public.update_pending_charge(p_charge_id uuid, p_amount numeric, p_due_date date)
returns void language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare v_charge public.charges;
begin
  if not (select public.is_admin()) then raise exception 'Somente o administrador pode editar cobranças.' using errcode = '42501'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'O valor da cobrança deve ser maior que zero.' using errcode = '22023'; end if;
  if p_due_date is null then raise exception 'Informe uma data de vencimento.' using errcode = '22023'; end if;
  select * into v_charge from public.charges where id = p_charge_id for update;
  if not found then raise exception 'Cobrança não encontrada.' using errcode = 'P0002'; end if;
  if v_charge.status <> 'pending' then raise exception 'Somente cobranças em aberto podem ser editadas.' using errcode = '22023'; end if;
  if exists (select 1 from public.payment_records where charge_id = p_charge_id) then
    raise exception 'Esta cobrança já possui pagamento registrado e não pode ser editada.' using errcode = '22023';
  end if;
  update public.charges set amount = p_amount, due_date = p_due_date where id = p_charge_id;
end;
$$;
revoke all on function public.update_pending_charge(uuid, numeric, date) from public, anon;
grant execute on function public.update_pending_charge(uuid, numeric, date) to authenticated;

create or replace function public.update_billing_schedule(
  p_schedule_id uuid, p_amount numeric, p_next_due_date date, p_frequency text,
  p_custom_interval_days integer default null
)
returns void language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare v_schedule public.billing_schedules; v_frequency public.billing_frequency;
begin
  if not (select public.is_admin()) then raise exception 'Somente o administrador pode editar recorrências.' using errcode = '42501'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'O valor da recorrência deve ser maior que zero.' using errcode = '22023'; end if;
  if p_next_due_date is null or p_next_due_date < current_date then
    raise exception 'A próxima cobrança precisa ter uma data atual ou futura.' using errcode = '22023';
  end if;
  begin v_frequency := p_frequency::public.billing_frequency;
  exception when invalid_text_representation then raise exception 'Frequência de cobrança inválida.' using errcode = '22023';
  end;
  if v_frequency = 'custom' and (p_custom_interval_days is null or p_custom_interval_days not between 1 and 365) then
    raise exception 'O intervalo personalizado deve ficar entre 1 e 365 dias.' using errcode = '22023';
  end if;
  if v_frequency <> 'custom' and p_custom_interval_days is not null then
    raise exception 'O intervalo personalizado só pode ser informado na frequência personalizada.' using errcode = '22023';
  end if;
  select * into v_schedule from public.billing_schedules where id = p_schedule_id for update;
  if not found then raise exception 'Recorrência não encontrada.' using errcode = 'P0002'; end if;
  if not v_schedule.active then raise exception 'Esta recorrência está cancelada e não pode ser editada.' using errcode = '22023'; end if;
  update public.billing_schedules
  set amount = p_amount, frequency = v_frequency, custom_interval_days = p_custom_interval_days,
      next_due_date = p_next_due_date, billing_day = extract(day from p_next_due_date)::smallint
  where id = p_schedule_id;
end;
$$;
revoke all on function public.update_billing_schedule(uuid, numeric, date, text, integer) from public, anon;
grant execute on function public.update_billing_schedule(uuid, numeric, date, text, integer) to authenticated;

create or replace function public.update_class_recurrence(
  p_rule_id uuid, p_local_time time, p_duration_minutes integer, p_meet_url text default null
)
returns integer language plpgsql security invoker set search_path = pg_catalog, public
as $$
declare v_rule public.recurrence_rules; v_updated integer := 0;
begin
  if not public.is_admin() then raise exception 'Somente o administrador pode editar horários de turma.' using errcode = '42501'; end if;
  if p_local_time is null then raise exception 'Informe o horário da aula.' using errcode = '22023'; end if;
  if p_duration_minutes is null or p_duration_minutes not between 15 and 240 then
    raise exception 'A duração deve estar entre 15 e 240 minutos.' using errcode = '22023';
  end if;
  select * into v_rule from public.recurrence_rules where id = p_rule_id for update;
  if not found or not v_rule.active then raise exception 'Horário recorrente não encontrado ou já cancelado.' using errcode = 'P0002'; end if;
  if exists (
    select 1 from public.recurrence_rules other_rule
    where other_rule.class_id = v_rule.class_id and other_rule.active and other_rule.id <> v_rule.id
      and other_rule.weekday = v_rule.weekday
      and (other_rule.ends_on is null or v_rule.starts_on <= other_rule.ends_on)
      and (v_rule.ends_on is null or other_rule.starts_on <= v_rule.ends_on)
      and extract(epoch from other_rule.local_time) < extract(epoch from p_local_time) + (p_duration_minutes * 60)
      and extract(epoch from p_local_time) < extract(epoch from other_rule.local_time) + (other_rule.duration_minutes * 60)
  ) then
    raise exception 'Já existe outro horário sobreposto neste dia para a turma.' using errcode = '23505';
  end if;
  update public.recurrence_rules
  set local_time = p_local_time, duration_minutes = p_duration_minutes,
      meet_url = nullif(trim(coalesce(p_meet_url, '')), '')
  where id = p_rule_id;
  update public.class_sessions s
  set starts_at = (((s.starts_at at time zone v_rule.timezone)::date + p_local_time) at time zone v_rule.timezone),
      duration_minutes = p_duration_minutes,
      meet_url = nullif(trim(coalesce(p_meet_url, '')), '')
  where s.recurrence_rule_id = p_rule_id and s.status = 'scheduled' and s.starts_at >= now();
  get diagnostics v_updated = row_count;
  return v_updated;
end;
$$;
revoke all on function public.update_class_recurrence(uuid, time, integer, text) from public, anon;
grant execute on function public.update_class_recurrence(uuid, time, integer, text) to authenticated;

create index if not exists activity_releases_activity_id_idx on public.activity_releases(activity_id);
create index if not exists activity_releases_released_by_idx on public.activity_releases(released_by) where released_by is not null;
-- payment_settings.updated_by intentionally remains unindexed: payment_settings is a singleton configuration row.

commit;

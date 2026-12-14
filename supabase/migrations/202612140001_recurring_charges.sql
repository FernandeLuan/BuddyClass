-- Support recurring charges from the teacher finance workflow.
-- The first charge is created immediately. A daily database job creates the next
-- charge(s) when their due dates arrive and advances each schedule atomically.

create extension if not exists pg_cron;

alter table public.billing_schedules
  add column if not exists billing_day smallint;

update public.billing_schedules
set billing_day = extract(day from next_due_date)::smallint
where billing_day is null;

alter table public.billing_schedules
  alter column billing_day set not null;

alter table public.billing_schedules
  drop constraint if exists billing_schedules_billing_day_check;
alter table public.billing_schedules
  add constraint billing_schedules_billing_day_check
  check (billing_day between 1 and 31);

create or replace function public.next_billing_due_date(
  p_due_date date,
  p_frequency public.billing_frequency,
  p_custom_interval_days integer default null,
  p_billing_day smallint default null
)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_next_month date;
  v_last_day date;
  v_anchor_day smallint;
begin
  case p_frequency
    when 'weekly' then
      return p_due_date + 7;
    when 'biweekly' then
      return p_due_date + 14;
    when 'custom' then
      if p_custom_interval_days is null or p_custom_interval_days not between 1 and 365 then
        raise exception 'O intervalo personalizado deve ficar entre 1 e 365 dias.';
      end if;
      return p_due_date + p_custom_interval_days;
    when 'monthly' then
      v_next_month := (date_trunc('month', p_due_date)::date + interval '1 month')::date;
      v_last_day := (v_next_month + interval '1 month - 1 day')::date;
      v_anchor_day := coalesce(p_billing_day, extract(day from p_due_date)::smallint);
      return make_date(
        extract(year from v_next_month)::integer,
        extract(month from v_next_month)::integer,
        least(v_anchor_day::integer, extract(day from v_last_day)::integer)
      );
  end case;
  raise exception 'Frequência de cobrança inválida.';
end;
$$;

revoke all on function public.next_billing_due_date(date, public.billing_frequency, integer, smallint) from public, anon;
grant execute on function public.next_billing_due_date(date, public.billing_frequency, integer, smallint) to authenticated;
grant execute on function public.next_billing_due_date(date, public.billing_frequency, integer, smallint) to authenticated;

create or replace function public.create_charge_with_recurrence(
  p_student_id uuid,
  p_amount numeric,
  p_due_date date,
  p_frequency text default null,
  p_custom_interval_days integer default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_frequency public.billing_frequency;
  v_schedule_id uuid;
  v_charge_id uuid;
  v_billing_day smallint;
begin
  if not (select public.is_admin()) then
    raise exception 'Somente o administrador pode registrar cobranças.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.student_profiles
    where profile_id = p_student_id and account_status = 'active'
  ) then
    raise exception 'Selecione um aluno ativo para registrar a cobrança.';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'O valor da cobrança deve ser maior que zero.';
  end if;
  if p_due_date is null then
    raise exception 'Informe a data de vencimento.';
  end if;

  if p_frequency is not null then
    begin
      v_frequency := p_frequency::public.billing_frequency;
    exception when invalid_text_representation then
      raise exception 'Frequência de cobrança inválida.';
    end;

    if v_frequency = 'custom' and (p_custom_interval_days is null or p_custom_interval_days not between 1 and 365) then
      raise exception 'O intervalo personalizado deve ficar entre 1 e 365 dias.';
    end if;
    if v_frequency <> 'custom' and p_custom_interval_days is not null then
      raise exception 'O intervalo personalizado só pode ser informado na frequência personalizada.';
    end if;

    v_billing_day := extract(day from p_due_date)::smallint;
    insert into public.billing_schedules (
      student_id, amount, currency, frequency, custom_interval_days, next_due_date, billing_day, active
    ) values (
      p_student_id,
      p_amount,
      'BRL',
      v_frequency,
      p_custom_interval_days,
      public.next_billing_due_date(p_due_date, v_frequency, p_custom_interval_days, v_billing_day),
      v_billing_day,
      true
    )
    returning id into v_schedule_id;
  elsif p_custom_interval_days is not null then
    raise exception 'Informe uma frequência antes de definir um intervalo personalizado.';
  end if;

  insert into public.charges (student_id, schedule_id, amount, currency, due_date)
  values (p_student_id, v_schedule_id, p_amount, 'BRL', p_due_date)
  returning id into v_charge_id;

  return v_charge_id;
end;
$$;

revoke all on function public.create_charge_with_recurrence(uuid, numeric, date, text, integer) from public, anon;
grant execute on function public.create_charge_with_recurrence(uuid, numeric, date, text, integer) to authenticated;

create or replace function public.generate_due_billing_charges()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_schedule record;
  v_due_date date;
  v_created integer := 0;
begin
  for v_schedule in
    select id, student_id, amount, currency, frequency, custom_interval_days, next_due_date, billing_day
    from public.billing_schedules
    where active = true and next_due_date <= current_date
    order by next_due_date, id
    for update skip locked
  loop
    v_due_date := v_schedule.next_due_date;
    while v_due_date <= current_date loop
      insert into public.charges (student_id, schedule_id, amount, currency, due_date)
      values (
        v_schedule.student_id,
        v_schedule.id,
        v_schedule.amount,
        v_schedule.currency,
        v_due_date
      );
      v_created := v_created + 1;

      v_due_date := public.next_billing_due_date(
        v_due_date,
        v_schedule.frequency,
        v_schedule.custom_interval_days,
        v_schedule.billing_day
      );
      update public.billing_schedules
      set next_due_date = v_due_date
      where id = v_schedule.id;
    end loop;
  end loop;

  return v_created;
end;
$$;

revoke all on function public.generate_due_billing_charges() from public, anon, authenticated;

-- São Paulo is UTC-3: 03:00 UTC keeps the generation close to local midnight.
select cron.unschedule(jobid)
from cron.job
where jobname = 'buddyclass-generate-recurring-charges';

select cron.schedule(
  'buddyclass-generate-recurring-charges',
  '0 3 * * *',
  'select public.generate_due_billing_charges();'
);

comment on function public.create_charge_with_recurrence(uuid, numeric, date, text, integer) is
  'Creates one initial charge and, optionally, an active recurring billing schedule.';
comment on function public.generate_due_billing_charges() is
  'Creates every due charge from active billing schedules and advances each next_due_date.';

-- Materialize recurring installments for the whole current month and notify the
-- student once for each real charge record. The daily cron remains idempotent.

create unique index if not exists charges_schedule_due_date_unique_idx
  on public.charges (schedule_id, due_date)
  where schedule_id is not null;

create or replace function public.generate_due_billing_charges()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_schedule record;
  v_due_date date;
  v_month_start date;
  v_month_end date;
  v_created integer := 0;
  v_inserted integer := 0;
begin
  v_month_start := date_trunc('month', current_date)::date;
  v_month_end := (
    v_month_start + interval '1 month - 1 day'
  )::date;

  for v_schedule in
    select id, student_id, amount, currency, frequency,
           custom_interval_days, next_due_date, billing_day
    from public.billing_schedules
    where active = true
      and next_due_date <= v_month_end
    order by next_due_date, id
    for update skip locked
  loop
    v_due_date := v_schedule.next_due_date;

    -- Do not retroactively create missed installments from older months.
    -- The objective is to make every remaining installment of this month
    -- available from the start of the month, without producing a backlog.
    while v_due_date < v_month_start loop
      v_due_date := public.next_billing_due_date(
        v_due_date,
        v_schedule.frequency,
        v_schedule.custom_interval_days,
        v_schedule.billing_day
      );
    end loop;

    while v_due_date <= v_month_end loop
      insert into public.charges (
        student_id, schedule_id, amount, currency, due_date
      )
      values (
        v_schedule.student_id,
        v_schedule.id,
        v_schedule.amount,
        v_schedule.currency,
        v_due_date
      )
      on conflict (schedule_id, due_date)
        where schedule_id is not null
        do nothing;

      get diagnostics v_inserted = row_count;
      v_created := v_created + v_inserted;

      v_due_date := public.next_billing_due_date(
        v_due_date,
        v_schedule.frequency,
        v_schedule.custom_interval_days,
        v_schedule.billing_day
      );
    end loop;

    update public.billing_schedules
    set next_due_date = v_due_date
    where id = v_schedule.id;
  end loop;

  return v_created;
end;
$$;

revoke all on function public.generate_due_billing_charges()
  from public, anon, authenticated;

create or replace function public.notify_student_of_new_charge()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (
    recipient_id,
    title,
    body,
    notification_type,
    related_entity_type,
    related_entity_id
  )
  values (
    new.student_id,
    'Nova cobrança lançada',
    'Uma cobrança de ' || to_char(new.amount, 'FM999999990D00') || ' ' ||
      new.currency || ' foi lançada. Vencimento: ' ||
      to_char(new.due_date, 'DD/MM/YYYY') || '.',
    'payment_charge_created',
    'charge',
    new.id
  )
  on conflict (recipient_id, related_entity_type, related_entity_id)
    where related_entity_id is not null
    do nothing;

  return new;
end;
$$;

revoke all on function public.notify_student_of_new_charge()
  from public, anon, authenticated;

drop trigger if exists charges_notify_student_after_insert on public.charges;
create trigger charges_notify_student_after_insert
  after insert on public.charges
  for each row execute function public.notify_student_of_new_charge();

comment on function public.generate_due_billing_charges() is
  'Materializes all recurring installments whose due dates fall in the current month, then advances each schedule. The unique schedule/date index makes daily execution idempotent.';
comment on function public.notify_student_of_new_charge() is
  'Creates one in-app notification for each actual charge record. Forecast rows are not notified because they are not persisted charges.';

-- Populate the current month immediately when this migration is released.
-- The unique schedule/date index keeps this safe if the daily cron already ran.
select public.generate_due_billing_charges();

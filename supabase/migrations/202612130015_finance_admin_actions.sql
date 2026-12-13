-- Finance actions are restricted to administrators and run transactionally.
-- Payment confirmation creates the payment record and updates the charge status
-- in one database operation. The form creates one-off charges per active student.

grant usage on schema public to authenticated;
grant select, insert, update, delete on table
  public.billing_profiles,
  public.billing_schedules,
  public.charges,
  public.payment_records
to authenticated;

create or replace function public.confirm_charge_payment(
  p_charge_id uuid,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_charge public.charges%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Somente o administrador pode confirmar pagamentos.';
  end if;

  select * into v_charge
  from public.charges
  where id = p_charge_id
  for update;

  if not found then
    raise exception 'Cobrança não encontrada.';
  end if;

  if v_charge.status::text <> 'pending' then
    raise exception 'Somente cobranças em aberto podem ser confirmadas.';
  end if;

  insert into public.payment_records (charge_id, amount, confirmed_by, note)
  values (v_charge.id, v_charge.amount, auth.uid(), nullif(trim(coalesce(p_note, '')), ''));

  update public.charges set status = 'paid' where id = v_charge.id;
end;
$$;

create or replace function public.cancel_charge(p_charge_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_charge public.charges%rowtype;
begin
  if not public.is_admin() then
    raise exception 'Somente o administrador pode cancelar cobranças.';
  end if;

  select * into v_charge
  from public.charges
  where id = p_charge_id
  for update;

  if not found then
    raise exception 'Cobrança não encontrada.';
  end if;

  if v_charge.status::text <> 'pending' then
    raise exception 'Somente cobranças em aberto podem ser canceladas.';
  end if;

  update public.charges set status = 'canceled' where id = v_charge.id;
end;
$$;

revoke all on function public.confirm_charge_payment(uuid, text) from public;
revoke all on function public.cancel_charge(uuid) from public;
grant execute on function public.confirm_charge_payment(uuid, text) to authenticated;
grant execute on function public.cancel_charge(uuid) to authenticated;

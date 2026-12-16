-- Keep a device push endpoint associated with only the currently authenticated account.
-- Subscription keys remain server-only; browser clients can register but cannot read them.

drop policy if exists push_subscriptions_owner_manage on public.push_subscriptions;
revoke all on table public.push_subscriptions from anon, authenticated;
grant select, insert, update, delete on table public.push_subscriptions to service_role;

create or replace function public.register_push_subscription(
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

  -- A browser's active subscription belongs only to the currently signed-in
  -- account. Remove any previous association before storing the new owner.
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

revoke all on function public.register_push_subscription(text,text,text,text) from public, anon;
grant execute on function public.register_push_subscription(text,text,text,text) to authenticated;

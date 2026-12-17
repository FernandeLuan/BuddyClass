-- Revocable personal calendar feed URLs. Only a one-way ICS subscription is exposed;
-- the raw bearer token is returned once and only its SHA-256 digest is stored.

create table if not exists public.calendar_feed_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

create unique index if not exists calendar_feed_tokens_one_active_per_user_idx
  on public.calendar_feed_tokens(user_id)
  where revoked_at is null;

create index if not exists calendar_feed_tokens_token_hash_idx
  on public.calendar_feed_tokens(token_hash)
  where revoked_at is null;

alter table public.calendar_feed_tokens enable row level security;

drop policy if exists calendar_feed_tokens_owner_read on public.calendar_feed_tokens;
create policy calendar_feed_tokens_owner_read
  on public.calendar_feed_tokens
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.calendar_feed_tokens from public, anon;
grant select on table public.calendar_feed_tokens to authenticated;
grant select, insert, update, delete on table public.calendar_feed_tokens to service_role;

create or replace function public.create_calendar_feed_token()
returns table(token_id uuid, token text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_token text;
  v_token_id uuid;
begin
  if v_user_id is null then
    raise exception 'Autenticação necessária.' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = v_user_id
      and (
        p.role = 'admin'
        or exists (
          select 1 from public.student_profiles sp
          where sp.profile_id = p.id and sp.account_status = 'active'
        )
      )
  ) then
    raise exception 'Conta sem acesso ativo ao calendário.' using errcode = '42501';
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');

  update public.calendar_feed_tokens
  set revoked_at = now()
  where user_id = v_user_id and revoked_at is null;

  insert into public.calendar_feed_tokens(user_id, token_hash)
  values (v_user_id, encode(extensions.digest(v_token, 'sha256'), 'hex'))
  returning id into v_token_id;

  return query select v_token_id, v_token;
end;
$$;

revoke all on function public.create_calendar_feed_token() from public, anon;
grant execute on function public.create_calendar_feed_token() to authenticated;

create or replace function public.revoke_calendar_feed_token(p_token_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := (select auth.uid());
  v_count integer;
begin
  if v_user_id is null then
    raise exception 'Autenticação necessária.' using errcode = '42501';
  end if;

  update public.calendar_feed_tokens
  set revoked_at = now()
  where id = p_token_id
    and user_id = v_user_id
    and revoked_at is null;

  get diagnostics v_count = row_count;
  return v_count = 1;
end;
$$;

revoke all on function public.revoke_calendar_feed_token(uuid) from public, anon;
grant execute on function public.revoke_calendar_feed_token(uuid) to authenticated;

comment on table public.calendar_feed_tokens is
  'Revocable bearer tokens for read-only ICS subscriptions. Only SHA-256 token digests are stored; raw tokens are returned only at creation.';

-- Shared payment instructions configured by the administrator and shown
-- read-only to active students in their own Financial area.
begin;

create table if not exists public.payment_settings (
  id smallint primary key default 1 check (id = 1),
  recipient_name text,
  recipient_document text,
  pix_key text,
  pix_key_type text check (pix_key_type is null or pix_key_type in ('cpf','cnpj','email','phone','random')),
  bank_name text,
  bank_code text,
  bank_branch text,
  bank_account text,
  bank_account_digit text,
  bank_account_type text check (bank_account_type is null or bank_account_type in ('checking','savings','payment')),
  payment_instructions text,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  check (
    pix_key is not null
    or bank_name is not null
    or bank_account is not null
    or payment_instructions is not null
    or recipient_name is not null
  )
);

alter table public.payment_settings enable row level security;

drop policy if exists "payment_settings_active_students_read" on public.payment_settings;
create policy "payment_settings_active_students_read"
on public.payment_settings
for select to authenticated
using ((select public.is_admin()) or (select public.is_active_student()));

drop policy if exists "payment_settings_admin_manage" on public.payment_settings;
create policy "payment_settings_admin_manage"
on public.payment_settings
for all to authenticated
using ((select public.is_admin()))
with check ((select public.is_admin()));

grant select, insert, update on public.payment_settings to authenticated;
revoke all on public.payment_settings from anon;

comment on table public.payment_settings is
  'Single set of payment instructions owned by the administrator and readable by active Buddy Class students.';
comment on column public.payment_settings.pix_key is
  'Pix key displayed to active students as a payment destination.';
comment on column public.payment_settings.payment_instructions is
  'Additional payment guidance displayed in the student financial area.';

commit;

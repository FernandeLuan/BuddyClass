-- Seed the administrator-provided Pix and bank destination details.
-- Account type and recipient name are intentionally left blank: they were not
-- included in the information supplied for this configuration.
begin;

insert into public.payment_settings (
  id,
  pix_key,
  pix_key_type,
  bank_name,
  bank_code,
  bank_branch,
  bank_account,
  bank_account_digit,
  updated_at
)
values (
  1,
  'luan.fernande2001@gmail.com',
  'email',
  'Nu Pagamentos S.A. - Instituição de Pagamento',
  '0260',
  '0001',
  '22899065',
  '7',
  now()
)
on conflict (id) do update set
  pix_key = excluded.pix_key,
  pix_key_type = excluded.pix_key_type,
  bank_name = excluded.bank_name,
  bank_code = excluded.bank_code,
  bank_branch = excluded.bank_branch,
  bank_account = excluded.bank_account,
  bank_account_digit = excluded.bank_account_digit,
  updated_at = now();

commit;

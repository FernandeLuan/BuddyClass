-- Normalize the Nubank recipient name displayed in student payment details.
-- Keep the bank code in its own field so the UI can show it beside the name.
begin;

update public.payment_settings
set bank_name = 'Nu Pagamentos S.A.',
    updated_at = now()
where id = 1
  and bank_name = 'Nu Pagamentos S.A. - Instituição de Pagamento';

commit;

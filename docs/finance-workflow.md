# Financeiro do Buddy Class

## Dados de recebimento

O administrador configura um único conjunto de dados de recebimento na área **Financeiro**. Os campos são opcionais e podem contemplar:

- Titular e CPF/CNPJ.
- Chave Pix e tipo da chave.
- Banco, código do banco, agência e conta.
- Tipo da conta.
- Orientações complementares para identificar ou comprovar o pagamento.

Os dados são salvos em `public.payment_settings` pela migration `202612130025_payment_settings.sql`.

## Visibilidade

- Administradores podem consultar e alterar os dados.
- Alunos com conta ativa podem apenas consultar os dados na área **Meu financeiro**.
- Contas convidadas ou inativas não recebem acesso à tabela.
- Dados de cobrança e pagamentos continuam individualizados por aluno nas tabelas existentes (`billing_profiles`, `billing_schedules`, `charges` e `payment_records`).

O cadastro de recebimento não confirma pagamentos automaticamente. A confirmação continua sendo uma ação do administrador na cobrança correspondente.

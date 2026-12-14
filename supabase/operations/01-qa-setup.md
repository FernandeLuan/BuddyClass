# Preparação da homologação mobile em produção

Use exclusivamente as duas identidades reservadas abaixo. Os endereços usam o domínio reservado `.invalid` e não recebem e-mails.

## 1. Criar as contas de teste no Supabase Auth

No projeto BuddyClass, abra **Authentication → Users → Add user → Create new user** e crie:

- `qa-admin@buddyclass.invalid` — defina uma senha forte e marque **Auto Confirm User**.
- `qa-student@buddyclass.invalid` — defina outra senha forte e marque **Auto Confirm User**.

Não use contas reais de alunos ou professores. Não reutilize a mesma senha.

O trigger de criação de perfil do Buddy Class ignora usuários que não foram convidados. Por isso, o seed abaixo cria os perfis somente para esses dois endereços reservados e atribui os papéis de QA.

## 2. Criar os dados isolados

No **SQL Editor** do Supabase, execute o arquivo:

`supabase/operations/02-seed-qa-test-data.sql`

O script é transacional e idempotente. Ele cria dados fictícios marcados com `[QA]`, usando IDs reservados `e1000000-...`. Não envia convites nem altera registros fora das identidades e IDs reservados.

## 3. Cadastrar as senhas no GitHub Actions

No repositório **Settings → Secrets and variables → Actions → New repository secret**, crie:

- `E2E_ADMIN_PASSWORD` — senha da conta `qa-admin@buddyclass.invalid`.
- `E2E_STUDENT_PASSWORD` — senha da conta `qa-student@buddyclass.invalid`.

As senhas não devem ser gravadas no repositório, em arquivos `.env` versionados ou em mensagens de log.

## 4. Executar os testes autenticados

No GitHub, abra **Actions → Buddy Class mobile E2E → Run workflow**. A execução manual roda o smoke público e os fluxos autenticados do professor e do aluno em Chromium e WebKit.

Os testes validam navegação do professor, alunos, financeiro, turma, curso, atividade liberada e ocultação do gabarito para o aluno.

## 5. Limpeza

Depois da homologação, execute no SQL Editor:

`supabase/operations/03-cleanup-qa-test-data.sql`

A limpeza remove somente os registros dos IDs fixos de fixture. Ela preserva as duas contas Auth e seus perfis QA para reutilização. Para encerrar definitivamente a homologação, exclua as duas identidades reservadas em **Authentication → Users** depois de executar a limpeza.

## Cuidados

- Nunca use os scripts de QA como rotina de reset geral do banco.
- Não altere os IDs reservados sem atualizar seed, limpeza e verificações.
- Os dados de homologação não representam cobranças ou pagamentos reais.
- O CI de integração usa um Supabase efêmero; esse pipeline não cria contas nem dados no projeto de produção.

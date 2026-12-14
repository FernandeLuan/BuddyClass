# Homologação do Buddy Class em produção (dados exclusivos de QA)

A URL continua sendo o Worker de produção, mas a massa de dados é isolada por duas identidades reservadas e registros com IDs fixos. O fluxo automatizado público não autentica nem altera o banco.

> **Atenção — fluxo de QA legado:** o repositório também mantém `.github/workflows/production-qa.yml`, que usa as contas `qa-admin@buddyclass.test` / `qa-student@buddyclass.test` e os secrets `QA_ADMIN_PASSWORD` / `QA_STUDENT_PASSWORD`. Esse é um fluxo anterior, separado desta preparação. A execução automática mais recente após o deploy foi concluída sem executar seed ou testes porque esses secrets não estavam configurados. Para esta homologação, use somente as contas `.invalid` e os secrets `E2E_ADMIN_PASSWORD` / `E2E_STUDENT_PASSWORD` descritos abaixo; não configure os secrets do fluxo legado, para não manter duas massas e duas rotinas paralelas.

## 1. Criar as contas dedicadas

No Supabase Dashboard → Authentication → Users, crie duas identidades com senha forte e marque ambas como confirmadas:

- `qa-admin@buddyclass.invalid` — nome `QA Professor`
- `qa-student@buddyclass.invalid` — nome `QA Aluno`

O domínio `.invalid` é deliberadamente não entregável. Não use seu e-mail pessoal nem e-mail de aluno real. As contas devem ser usadas somente para homologação.

## 2. Inserir dados fictícios

Abra Supabase Dashboard → SQL Editor e execute o conteúdo completo de:

`supabase/operations/02-seed-qa-test-data.sql`

O script verifica as duas identidades, promove exclusivamente o endereço reservado QA de professor, mantém o perfil QA de aluno, e cria turma, matrícula, curso, módulo, atividade liberada, atividade em rascunho, gabaritos privados, encontros e quatro estados de cobrança. O script é idempotente.

## 3. Configurar os segredos do GitHub Actions

No GitHub → Settings → Secrets and variables → Actions → New repository secret, configure:

- `E2E_ADMIN_PASSWORD`: senha da conta `qa-admin@buddyclass.invalid`
- `E2E_STUDENT_PASSWORD`: senha da conta `qa-student@buddyclass.invalid`

O e-mail é fixado no Playwright em `qa-admin@buddyclass.invalid` e `qa-student@buddyclass.invalid`; não é necessário adicionar esses e-mails como secrets.

Não coloque senhas em arquivos, commits, prints ou mensagens.

## 4. Ativar monitoramento de erros (Sentry)

O código já inicializa Sentry somente quando `VITE_SENTRY_DSN` é fornecido e remove informações pessoais, campos de formulário, headers, cookies, query strings, mensagens e breadcrumbs dos eventos antes do envio.

1. Crie um projeto Sentry para React/Browser no plano que escolher.
2. Copie o DSN público do projeto.
3. No Cloudflare Dashboard → Workers & Pages → buddyclass → Settings → Builds → Build variables and secrets, adicione a variável de build `VITE_SENTRY_DSN` com o DSN.
4. Faça um novo deploy do Worker.
5. Confirme no Sentry que um evento de teste aparece sem identidade, conteúdo de formulário ou mensagem sensível.

O DSN é uma chave de identificação do projeto no browser, não deve ser confundido com token administrativo. Não habilite tracing/performance nesta primeira rodada.

## 5. Rodar os testes

O workflow `.github/workflows/mobile-e2e.yml` executa os testes públicos em Chromium e WebKit em cada pull request e também pode ser iniciado manualmente. Depois de configurar os secrets, a suíte autenticada `tests/e2e/mobile-smoke.spec.ts` pode ser executada separadamente por alguém autorizado.

Para rodar localmente:

```bash
E2E_BASE_URL=https://buddyclass.luan-fernande2001.workers.dev \
E2E_ADMIN_PASSWORD='...' \
E2E_STUDENT_PASSWORD='...' \
npm run test:e2e
```

Use somente em máquina segura e evite salvar o histórico do shell com as senhas.

## 6. Remover os dados de QA

Quando terminar a rodada, execute `supabase/operations/03-cleanup-qa-test-data.sql` no SQL Editor. O script valida que as duas contas reservadas continuam marcadas como QA e remove apenas os IDs fixos da massa. Ele preserva as duas identidades Auth para que os testes possam ser repetidos.

## Limites da primeira rodada

- Testes Playwright públicos: leitura apenas, sem Auth e sem escrita.
- Testes autenticados: dependem das duas contas QA e dos secrets de senha.
- Transações financeiras: exercitar somente com cobranças [QA]; nunca registrar transferências ou pagamentos reais.
- Teste de e-mail/convites: não enviar convites para domínios reais durante a homologação.
- Sentry: não estará ativo enquanto o DSN não for configurado no Cloudflare.

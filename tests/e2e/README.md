# Testes E2E mobile

Os testes públicos em `public-smoke.spec.ts` verificam a disponibilidade da aplicação em produção, a tela de autenticação, os controles essenciais, erros fatais de JavaScript e overflow horizontal em viewport móvel.

## Execução

```bash
E2E_BASE_URL=https://buddyclass.luan-fernande2001.workers.dev npm run test:e2e
```

A configuração Playwright executa em Chromium e WebKit com perfil de viewport iPhone.

O workflow `.github/workflows/mobile-e2e.yml` executa manualmente ou de segunda a sexta-feira contra a URL de produção. Ele não autentica, não cria registros, não envia convites e não altera dados.

## Testes autenticados e massa de dados

A suíte autenticada executa exclusivamente no workflow `.github/workflows/database-integration.yml`, usando uma instância Supabase local/efêmera e dois usuários reservados `.invalid` (professor e aluno).

O workflow gera sessões JWT assinadas com o segredo da instância descartável, apenas no processo Playwright. O segredo nunca é enviado ao bundle Vite nem usado contra produção. Os dados E2E são criados por operação idempotente e removidos por `cleanup-e2e-fixture.sql`; se o seed não terminar, a etapa de cleanup é ignorada porque o banco também é descartável. Os testes recusam a URL Supabase e o Worker de produção.

Não usar `service_role` no navegador, não desativar RLS e não executar limpeza ampla em tabelas compartilhadas. O E2E verifica fluxos autenticados e carregamento progressivo; o pgTAP continua sendo a validação principal de políticas e transações de banco.

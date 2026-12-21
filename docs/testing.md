# Testes e qualidade — Buddy Class

## Princípios

- Nenhuma conta, turma, cobrança ou resposta artificial é criada no projeto Supabase de produção.
- Testes de banco e fixtures autenticadas usam exclusivamente Supabase local/efêmero no GitHub Actions.
- Playwright público valida o build candidato e o smoke de login em produção, sem autenticar usuários reais e sem gravar dados.
- Testes autenticados de professor/aluno permanecem como especificação reutilizável e exigem um ambiente Supabase isolado.

## Comandos locais

```bash
npm test
npm run typecheck
npm run build
npx playwright test tests/e2e/public-smoke.spec.ts
```

## Workflows

| Workflow | Onde executa | Escopo |
|---|---|---|
| Validate Buddy Class | GitHub Actions | TypeScript, arquitetura, CSS, build e bundle Cloudflare |
| Buddy Class mobile E2E | Build candidato local + URL pública | Smoke público, sem escrita no banco de produção |
| Buddy Class database integration | Supabase local/efêmero | Migrations, fixtures `.invalid`, RLS/pgTAP e cleanup |
| Supabase migrations | Projeto configurado | Aplica somente migrations revisadas e publica Edge Functions |

## Testes autenticados

`tests/e2e/mobile-smoke.spec.ts` preserva cenários de tela para professor e aluno. Por segurança, fica ignorado a menos que todas as condições abaixo sejam atendidas:

- `E2E_ENVIRONMENT=isolated`;
- `E2E_SUPABASE_URL` aponta para um projeto dedicado não produtivo;
- `E2E_BASE_URL` aponta para o build desse mesmo ambiente;
- `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD`, `E2E_STUDENT_EMAIL` e `E2E_STUDENT_PASSWORD` são credenciais descartáveis desse ambiente.

O teste recusa explicitamente a URL Supabase de produção e o hostname do Worker de produção. Não configure credenciais de produção nesses testes.

## Fixtures de banco

Os arquivos `supabase/ci/*e2e*` e `supabase/ci/bootstrap-admin.sql` são usados pelo workflow de banco contra uma instância Supabase efêmera iniciada no runner. O seed/cleanup exige a identidade técnica local `ci-admin@buddyclass.invalid`. Não são procedimentos operacionais para executar no projeto de produção.

O workflow de QA que criava `E2E Admin`, `E2E Aluno`, turma, cobrança e notificações no Supabase de produção foi removido. As duas identidades de produção e os registros fictícios relacionados foram excluídos.

## O que não fazer

- Não usar `SUPABASE_SERVICE_ROLE_KEY` em scripts de Playwright ou no bundle frontend.
- Não usar o projeto Supabase de produção para fixtures, seed, cleanup ou testes de escrita.
- Não colocar e-mails, senhas, tokens ou chaves em arquivos versionados.
- Não apagar migrations históricas já aplicadas. Para corrigir o banco, criar uma migration nova.


## Mudanças de qualidade e arquitetura — 21/12/2026

- `npm run check` centraliza validação de arquitetura, estilos e TypeScript estrito.
- O validador impede dependência de UI a partir de `features`, importação entre telas aluno/professor e imports estáticos das telas mobile em `App.tsx`.
- O smoke público de Chromium/WebKit e pgTAP seguem como gates obrigatórios do PR.
- Testes Playwright autenticados não devem usar produção; executá-los apenas com `E2E_ENVIRONMENT=isolated` e Supabase descartável.

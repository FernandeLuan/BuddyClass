# Testes E2E mobile

Os testes públicos em `public-smoke.spec.ts` verificam a disponibilidade da aplicação em produção, a tela de autenticação, os controles essenciais, erros fatais de JavaScript e overflow horizontal em viewport móvel.

## Execução

```bash
E2E_BASE_URL=https://buddyclass.luan-fernande2001.workers.dev npm run test:e2e
```

A configuração Playwright executa em Chromium e WebKit com perfil de viewport iPhone.

O workflow `.github/workflows/mobile-e2e.yml` executa manualmente ou de segunda a sexta-feira contra a URL de produção. Ele não autentica, não cria registros, não envia convites e não altera dados.

## Testes autenticados e massa de dados

A suíte autenticada ainda não deve ser executada em produção até existir uma conta de teste isolada para professor e outra para aluno, ambas identificadas como QA e sem dados pessoais reais. Não reutilizar a conta pessoal do administrador nem a conta de um aluno real.

A massa de dados deve ser criada por operação idempotente, com identificadores/nome prefixados por `[QA]`, e removida somente por uma rotina que filtre exclusivamente esse marcador. Não usar `service_role` no navegador, não desativar RLS e não executar limpeza ampla em tabelas compartilhadas.

O projeto já possui testes unitários e testes pgTAP de integração/RLS executados contra Supabase local. Esses testes continuam sendo a validação principal de regras de banco; o E2E público não substitui testes autenticados, de autorização ou de transações financeiras.

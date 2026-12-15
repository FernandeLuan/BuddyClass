# Homologação automatizada do Buddy Class

## Fluxo único de QA

A homologação autenticada usa exclusivamente as duas contas técnicas `buddyclass.test`, criadas e atualizadas pelo script `scripts/qa/seed-test-data.mjs`:

- `qa-admin@buddyclass.test`
- `qa-student@buddyclass.test`

O script cria uma turma, curso, módulo, atividade liberada, gabarito privado, encontro e cobrança identificados com `[QA]`. A execução é idempotente. Não usa contas reais de alunos e não envia respostas nem confirma pagamentos nos testes de navegador atuais.

O workflow de referência é `.github/workflows/production-qa.yml`. O workflow `.github/workflows/mobile-e2e.yml` fica restrito ao smoke público: testa o build candidato nas PRs e a URL de produção em agenda/manual. Não há um segundo fluxo de autenticação em `.invalid`.

## Secrets necessários

No GitHub → Settings → Secrets and variables → Actions, configure:

| Secret | Finalidade |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Chave server-only do projeto Supabase, usada exclusivamente pelo seed/cleanup QA. |
| `QA_ADMIN_PASSWORD` | Senha exclusiva de `qa-admin@buddyclass.test`, mínimo 12 caracteres. |
| `QA_STUDENT_PASSWORD` | Senha exclusiva de `qa-student@buddyclass.test`, mínimo 12 caracteres. |
| `SENTRY_DSN` | Opcional; ativa o monitoramento remoto higienizado. |

A chave `SUPABASE_SERVICE_ROLE_KEY` deve ser copiada do painel Supabase e salva diretamente em GitHub Actions Secrets. Ela nunca é enviada ao navegador nem gravada no repositório. Não é necessário criar um token de Management API. As senhas devem ser aleatórias, exclusivas e não reutilizadas em contas pessoais.

## Execução

1. Configure os três secrets obrigatórios: `SUPABASE_SERVICE_ROLE_KEY`, `QA_ADMIN_PASSWORD` e `QA_STUDENT_PASSWORD`.
2. Abra Actions → Buddy Class production QA → Run workflow.
3. Selecione `seed-and-test` na primeira execução.
4. Confira os relatórios Chromium e WebKit nos artefatos da execução.

Depois da primeira configuração, o workflow executa seed idempotente e testes autenticados após cada deploy bem-sucedido e em agenda nos dias úteis. Ao final de execuções automáticas e de `seed-and-test`, os registros QA e as contas técnicas são removidos mesmo quando um teste falha; `seed-only` mantém a massa para inspeção. A ausência de secrets agora faz a validação falhar explicitamente; ela não apresenta mais um falso verde pulando os testes.

Operações manuais:
- `seed-and-test`: atualiza a massa isolada e executa E2E.
- `seed-only`: atualiza a massa sem navegador.
- `test-only`: executa E2E usando a massa já criada.
- `cleanup`: remove somente as contas e os registros QA identificados pelo script.

## Cobertura atual e limites

- Playwright público: abertura do login, controles essenciais, ausência de erros fatais de JavaScript e rolagem horizontal. Em PR, valida o build candidato servido localmente; por agenda/manual, valida o Worker publicado.
- Playwright autenticado: navegação do professor por Alunos, Financeiro, Turmas e Cursos/Módulos; acesso do aluno às atividades liberadas; ausência de atividade em rascunho e proteção do gabarito.
- Supabase local/pgTAP: RLS, matrícula, liberação, resposta, tentativas, feedback individual por questão, revisão parcial, notificações e operações financeiras.
- Não automatizados: OAuth Google, entrega real de e-mails, recuperação de senha, gestos nativos e validação visual em aparelhos físicos. Esses pontos exigem homologação manual.

Os relatórios Playwright, screenshots e traces são armazenados como artefatos do GitHub Actions por 14 dias. O Sentry não envia eventos até `SENTRY_DSN` estar configurado no ambiente de build.

# Auditoria técnica e desempenho — Buddy Class

Atualização: 17/12/2026

## Arquitetura confirmada

O modelo pedagógico é Curso → Módulos → Atividades. Turmas vinculam módulos; alunos são matriculados em turmas e recebem somente lotes liberados para matrículas ativas. Não há duplicação de cadastro nem vínculo aluno-curso paralelo.

A aplicação é mobile-first. Shells de administrador e aluno permanecem separados; domínio e acesso a dados ficam em `src/features/*`. A autorização é garantida pelo Supabase RLS e pelos RPCs, não por filtros visuais.

## Fronteira de dados

As telas de negócio não importam o cliente Supabase diretamente. Consultas e mutações estão organizadas em:
- `features/activities`: atividades, itens, gabaritos, fila e correções.
- `features/classes`: turmas, matrículas, módulos vinculados e agenda.
- `features/dashboard`: métricas do painel.
- `features/finance`: cobranças, recorrências, pagamentos e dados financeiros do aluno.
- `features/students`: diretório, convites, status, aprendizagem e calendário do aluno.
- `features/shared`: normalização de relacionamentos e regras puras.

Acesso direto ao Supabase permanece somente nas telas de autenticação e no `App.tsx`, responsável pelo ciclo global de sessão. `scripts/validate-architecture.mjs` verifica essa fronteira no build.

## Consultas e índices

A migration `202612150001_remove_legacy_rpc_and_index_foreign_keys.sql` adiciona índices para:
- chaves estrangeiras sem índice: lote por módulo, log por autor, cobrança por recorrência, vínculo de módulo por módulo, sessão por regra de recorrência, avaliação por criador, solicitação de suporte por matrícula e pagamento por confirmador;
- financeiro: cobrança por aluno/vencimento, lista administrativa por vencimento e plano ativo por aluno/próximo vencimento;
- aprendizagem: respostas por matrícula/atividade/data e avaliações publicadas por resposta/data.

O índice composto de cobranças começa por `student_id` e cobre a FK. Em `billing_schedules`, o índice parcial de planos ativos não cobre todas as linhas para verificações de FK; por isso permanece também um índice completo em `student_id`. A FK `payment_settings.updated_by` não recebe índice: a tabela é uma configuração singleton e o índice não teria seletividade útil.

A fila de correção mantém limite explícito de 150 respostas e a central de notificações de 20 itens. O financeiro ainda carrega o histórico por aluno e precisa de paginação por cursor quando o volume real justificar; não se deve reduzir limites e esconder histórico.

## Código morto e segurança

- O RPC legado `create_activity_with_items` foi removido porque ainda referenciava `unit_versions`, tabela já removida, e não tinha consumidor no frontend. O fluxo ativo usa `create_module_activity_with_questions`.
- Migrations históricas permanecem versionadas para preservar o histórico do banco.
- Os 18 índices sem uso observado pelo Advisor (incluindo os recém-criados, ainda sem tráfego suficiente) não foram removidos: o ambiente ainda tem pouco tráfego e estatísticas de uso não são representativas.
- As policies RLS permissivas sobrepostas não foram consolidadas automaticamente, pois podem representar caminhos distintos de leitura de aluno e administração.
- Os RPCs SECURITY DEFINER acessíveis a authenticated foram inspecionados: operações de professor verificam `is_admin()`; envio de resposta valida `auth.uid()`, matrícula, liberação e tentativas. Nenhum desses RPCs é executável por `anon`.
- A proteção contra senhas vazadas permanece uma configuração de Auth a ser habilitada no painel Supabase.

## Limites da análise

O build valida TypeScript estrito, integridade CSS e fronteira de dados. A suíte Supabase local executa migrations e pgTAP; Playwright valida navegação mobile em Chromium e WebKit. Não foram medidos ganhos de latência nem executado EXPLAIN ANALYZE com volume representativo. A auditoria de CSS não remove seletores automaticamente, pois classes dinâmicas e estados condicionais podem gerar falsos positivos.


## Advisor pós-deploy — 15/12/2026

Após a migration, o Advisor identifica 14 funções SECURITY DEFINER executáveis por authenticated (nenhuma por anon), 16 sobreposições de policies permissivas, uma FK sem índice em `payment_settings.updated_by` e 18 índices sem uso observado. A FK singleton permanece sem índice por baixa seletividade. Os índices novos ainda não aparecem como usados porque o ambiente tem pouco tráfego; manter até haver métricas representativas. A proteção contra senhas vazadas deve ser habilitada manualmente em Supabase Auth.


## Revisão de produção — 17/12/2026

### Segurança de privilégios

- As 28 tabelas do schema `public` estão com RLS habilitado.
- Foi identificado que os default ACLs concediam também `TRUNCATE`, `TRIGGER`, `REFERENCES` e `MAINTAIN` a `anon` e `authenticated`. RLS não protege `TRUNCATE`; esses privilégios não são usados pelo frontend.
- A migration `20261217185048_revoke_non_api_table_privileges.sql` remove esses quatro privilégios das tabelas existentes e dos default ACLs de `postgres`, preservando os grants de CRUD e todas as policies RLS. Default privileges de `supabase_admin` são gerenciados pela plataforma e não são alterados por esta migration do projeto. O teste pgTAP garante a fronteira das tabelas e dos defaults de `postgres`.
- O projeto tem 18 funções `SECURITY DEFINER` executáveis por `authenticated` e nenhuma por `anon`. Todas as 18 usam `search_path = ''`; as rotinas de escrita verificam `is_admin()`, e as rotinas do aluno verificam identidade, matrícula ativa, liberação e/ou propriedade. As funções de trigger e manutenção não são executáveis por papéis de API. O alerta do Advisor é genérico para funções `SECURITY DEFINER` expostas a usuários autenticados; não se deve revogar essas permissões em bloco.
- O Advisor identifica 17 pares de policies permissivas de leitura (admin + aluno). Elas representam caminhos de leitura distintos e foram preservadas; consolidá-las exige testes positivos e negativos de RLS, não remoção automática.
- `payment_settings.updated_by` é FK numa configuração singleton; manter sem índice é deliberado. `activity_releases.activity_id` e `released_by` devem ser reavaliadas quando a tabela crescer; hoje há apenas uma linha no ambiente de produção, portanto não há benefício mensurável em acrescentar índices agora.
- A proteção contra senhas vazadas ainda está desativada. Habilitar em Supabase Authentication → Settings → Password Security.

### Workflows e dados de teste

- O workflow `.github/workflows/production-qa.yml`, o seeder JavaScript, o runbook de produção e os scripts operacionais de seed/cleanup foram removidos da branch de trabalho.
- As fixtures autenticadas/SQL foram movidas para `supabase/ci`, usam identidades `.invalid` e exigem o administrador reservado da instância efêmera. Os testes Playwright continuam no repositório, mas ignoram os cenários autenticados quando o ambiente não for explicitamente isolado e nunca usam o Supabase/Worker de produção.
- As duas identidades técnicas e os registros de produção que o fluxo antigo havia criado foram removidos. O cleanup será repetido após a execução de QA antiga, que já estava em andamento antes da remoção do workflow.

### Limites de medição

Não foi executado `EXPLAIN ANALYZE` com volume representativo nem benchmark de latência. O achado de maior custo no frontend segue sendo `getDashboardSummary`, que pagina todo o histórico de respostas e avaliações para calcular pendências. Financeiro e catálogo pedagógico também carregam conjuntos sem paginação. Próxima evolução recomendada: agregação no banco para pendências e paginação por cursor no financeiro/histórico, sem reduzir limites a ponto de ocultar dados.


## Revisão de desempenho e modularidade — 21/12/2026

### Alterações implementadas no branch de manutenção

- `App.tsx` carrega telas mobile com `React.lazy` e usa `AppBootstrap` durante a restauração da sessão, validação do perfil e download de telas.
- O carregamento inicial do aluno usa a RPC `get_student_dashboard_context()` para contexto, progresso, contadores, materiais e ofensiva.
- Perguntas, respostas completas e feedback por questão foram retirados do carregamento da Home/Turma e movidos para a consulta ativada na aba Atividades.
- O dashboard do professor recebe os contadores da RPC `get_admin_dashboard_summary()` em uma operação agregada no banco.
- `StudentActivity`, `ActivityEvaluationModal` e `AttendancePanel` foram extraídos em componentes próprios.
- Cache do contexto do aluno é invalidado quando notificações de feedback mudam e após o envio de uma atividade.

### Limitações que permanecem

- Não foi feito benchmark de latência com dispositivos reais nem medição de p95; os ganhos esperados decorrem da redução de trabalho e dados no carregamento inicial. Medir novamente após o deploy.
- Não foi feita deduplicação em massa do CSS: muitas regras repetidas são sobrescritas por breakpoints/estados posteriores e remover automaticamente pode regredir o mobile. Consolidar por componente em PRs menores, com snapshots/inspeção visual.
- Financeiro e catálogos administrativos ainda precisam de paginação baseada em volume real. Não encurtar o histórico apenas para diminuir a resposta.
- O Advisor ainda lista FKs de tabelas de auditoria e configuração singleton sem índice; não adicionar índices redundantes sem olhar o plano e o volume da tabela.
- O CI existente testa build, smoke público, integração de banco e RLS. O cenário Playwright autenticado continua condicionado a projeto Supabase isolado; não executá-lo em produção.

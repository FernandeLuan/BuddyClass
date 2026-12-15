# Auditoria técnica — BuddyClass

Atualização: 14/12/2026

## Escopo desta revisão

O objetivo desta etapa foi concluir o fluxo pedagógico do BuddyClass sem duplicar cadastro, ficha administrativa ou histórico cadastral de alunos. O módulo de aprendizagem utiliza a identidade, os perfis e as matrículas existentes.

## Funcionalidades confirmadas no código

- Autenticação Supabase e leitura do perfil com distinção entre erro, ausência de perfil e sessão válida.
- Dashboard de administração com métricas, próximas aulas e atalhos; os três indicadores do dia ficam reunidos em um único cartão de resumo.
- Agenda com criação de encontros, recorrência semanal, remarcação e cancelamento individual.
- Lista administrativa dos alunos, com criação por convite e ações para inativar, cancelar convite e reativar acesso.
- Criação e listagem de turmas.
- Organização de cursos e módulos, com vínculo dos módulos às turmas.
- Atividades criadas pelo professor em módulos, com perguntas e respostas de referência privadas.
- Gabaritos em tabela privada, protegida por RLS para o professor.
- Área do aluno vinculada à matrícula ativa; exibe atividades liberadas para a turma e permite responder às perguntas, consultar correções e histórico de até três tentativas.
- Uma nova tentativa depende da avaliação anterior publicada pelo professor.
- Fila do professor acompanha respostas pendentes, correções publicadas e o histórico de devolutivas.
- Trigger do banco cria notificação ao aluno somente depois da publicação do feedback do professor.
- Central de notificações com contador, marcação como lida, filtro por destinatário e atualização Realtime.
- Financeiro com lançamento manual de cobranças por aluno, acompanhamento de pendências, confirmação de pagamento e cancelamento; pagamentos registrados em `payment_records` por operação transacional.

## Segurança relevante

- O aluno não recebe os gabaritos; `activity_item_keys` tem RLS de professor.
- O aluno envia respostas por RPC validado; não tem permissão para inserir diretamente em `student_responses`.
- O RPC valida matrícula ativa, vínculo do módulo à turma, lote liberado e limite/sequência de tentativas.
- A notificação é gerada no banco e vinculada ao aluno da matrícula da resposta.
- O cliente consulta e altera somente notificações com `recipient_id` da sessão atual.
- A correção é manual: o feedback só é publicado quando o professor confirma o envio; a notificação é gerada pelo banco depois dessa publicação.

## Migrations e deploy

As migrations históricas permanecem versionadas para preservar a integridade do histórico Supabase. A migration `202612130023_unify_module_activity_model.sql` estabelece o schema ativo do fluxo de atividades por módulo e remove as estruturas legadas de unidades/preparações. A migration `202612130024_remove_demo_seed_data.sql` remove registros sintéticos identificados pelo marcador de seed, preservando contas e registros não-demo.

- A migration de consolidação do modelo atual é `202612130023_unify_module_activity_model.sql`; o workflow de migrations aplicou as pendências com sucesso em 14/12/2026.
- O CI executa testes unitários, TypeScript estrito, validação estrutural de CSS, build e validação do bundle Cloudflare. A integração Supabase local executa seed/cleanup idempotentes e pgTAP.
- O workflow de deploy Cloudflare concluiu com sucesso e publicou o Worker.

## Correção manual

A correção é feita integralmente pelo professor. A chamada de IA, o tipo de sugestão, a interface e a Edge Function local foram removidos. Em 14/12/2026, o workflow Supabase confirmou a exclusão da função remota `suggest-evaluation` e a remoção do secret `GEMINI_API_KEY`.

## Limitações e validações ainda necessárias

1. Os testes autenticados Playwright usam duas contas técnicas isoladas de professor e aluno. A automação pós-deploy exige os secrets correspondentes; sem eles, a validação falha explicitamente.
2. Testar a experiência de Realtime, responsividade e acessibilidade em Safari/iPhone.
3. A fila do professor limita a consulta às 150 respostas mais recentes; implementar paginação para um histórico maior.
4. A central de notificações exibe as 20 notificações mais recentes; implementar paginação conforme necessidade.
5. A configuração de planos por aluno via `billing_profiles` e a validação física em aparelhos, OAuth Google e entrega de e-mails permanecem etapas manuais. A recorrência de cobranças via `billing_schedules` e a geração diária automática já estão implementadas.

## Observação

Build, deploy Cloudflare, migrations Supabase e testes automatizados de banco/RLS passaram. Isso não prova, por si só, funcionamento ponta a ponta em contas reais; ainda falta validar os fluxos completos e os dispositivos-alvo.

## Revisão arquitetural e de consultas — 14/12/2026

- **Plataforma:** `src/App.tsx` importa somente telas e shells de `src/platform/mobile`. `src/platform/web` contém apenas dois READMEs de planejamento; não há rotas, componentes, telas ou CSS desktop ativos.
- **Pastas:** a separação atual `app`, `components`, `features`, `lib`, `platform/mobile`, `platform/web`, `styles` e `supabase` é coerente. Nenhuma pasta foi movida ou criada nesta revisão.
- **Código morto:** o TypeScript está em modo `strict`, com `noUnusedLocals` e `noUnusedParameters`, e o build executa `tsc -b`. Isso detecta imports/variáveis locais não usados, mas não prova ausência de CSS morto ou exports públicos sem consumidores. Migrations históricas, placeholders da futura plataforma Web e assets sem referência comprovadamente obsoleta foram preservados.
- **IA:** não há pacote de IA no `package.json`, chamada de modelo no frontend nem Edge Function de IA no repositório. A única Edge Function local é `invite-student`. A remoção da função remota `suggest-evaluation` e do secret `GEMINI_API_KEY` foi confirmada pelo workflow Supabase em 14/12/2026.
- **Dados:** os principais padrões e limites de consultas estão documentados em `docs/architecture.md`. O banco remoto não foi submetido a `EXPLAIN ANALYZE` nesta revisão, pois isso exige acesso SQL ao projeto.
- **Testes:** existem testes unitários de domínio e testes automatizados pgTAP de integração/RLS, executados com Supabase local; a execução mais recente concluiu com sucesso em 14/12/2026. Os testes Playwright cobrem smoke público do build candidato e produção, além de navegação autenticada de leitura para contas técnicas. A suíte pgTAP cobre os fluxos transacionais e permissões de banco.


## Estabilização técnica — 15/12/2026

- **QA:** a pipeline de PR executa testes unitários, TypeScript, build, smoke mobile em Chromium/WebKit e integração Supabase local em todas as PRs. O QA autenticado de produção roda após deploy bem-sucedido e em agenda nos dias úteis; usa contas técnicas exclusivas e remove a massa após execuções automáticas e `seed-and-test`. Sem os três secrets obrigatórios, a etapa falha explicitamente em vez de apresentar um falso verde.
- **Limite operacional do QA:** `SUPABASE_SERVICE_ROLE_KEY`, `QA_ADMIN_PASSWORD` e `QA_STUDENT_PASSWORD` precisam ser cadastrados manualmente em GitHub → Settings → Secrets and variables → Actions. A conexão atual não permite gravar secrets no repositório.
- **Fronteira de dados:** mutações de turmas, vínculos de alunos/módulos, agenda, dashboard, convites, status de acesso e financeiro do aluno foram extraídas para `src/features/*`. As telas de negócio não devem acessar Supabase diretamente; a validação de arquitetura é executada no build.
- **Qualidade estática:** o build valida imports CSS, balanceamento de regras e seletores essenciais, além de TypeScript estrito. O script `scripts/validate-architecture.mjs` bloqueia consultas Supabase dentro das telas de negócio.
- **Repositório:** PRs mesclados e branches temporárias estão listados em `.github/branch-cleanup.json`; o workflow de limpeza remove essas refs após a atualização do manifesto chegar à `main`. As branches de manutenção antigas foram revisadas: os índices úteis foram incorporados à migration atual, a auditoria foi preservada em `docs/performance-audit.md` e o restante foi classificado como obsoleto. O manifesto remove essas refs após o merge.
- **Lockfile:** workflow dedicado gera `package-lock.json` e abre PR de revisão; após aprovação, CI e deploy passam a usar `npm ci`.
- **Governança:** a regra de proteção da `main` exige configuração manual em GitHub Settings → Rulesets. O procedimento e os checks recomendados estão em `docs/repository-governance.md`.
- **Supabase advisors:** a verificação remota identificou 14 funções SECURITY DEFINER acessíveis ao papel authenticated (com validação interna de papel/identidade em parte dos RPCs), 16 ocorrências de políticas permissivas sobrepostas, uma FK sem índice (payment_settings.updated_by, em tabela singleton, intencionalmente sem índice) e 18 índices sem uso observado após a criação dos novos índices e proteção contra senhas vazadas desativada. Não foram removidos grants, policies ou índices automaticamente: cada alteração precisa de revisão de autorização/consulta e evidência de uso para evitar regressão de acesso.


## Verificação pós-migration — 15/12/2026

- A migration `202612150001_remove_legacy_rpc_and_index_foreign_keys.sql` foi aplicada em produção.
- O RPC legado `create_activity_with_items` não existe mais; os RPCs de avaliação e envio de atividade continuam presentes.
- Os 14 índices planejados foram encontrados no banco após o deploy.
- O Advisor agora aponta 14 funções SECURITY DEFINER executáveis por authenticated, nenhuma por anon; as funções foram inspecionadas e mantêm verificações internas de identidade/papel. Permanecem 16 sobreposições de policies permissivas, uma FK sem índice na tabela singleton `payment_settings`, 18 índices sem uso observado e proteção contra senhas vazadas desativada.
- Os índices recém-criados aparecem como sem uso porque o projeto ainda tem pouco tráfego real; não removê-los com base apenas nessa métrica.
- QA autenticado pós-deploy foi ignorado por ausência dos secrets obrigatórios. O pipeline de PR e a integração local foram aprovados; a ativação do QA de produção depende da configuração manual dos secrets.
- A limpeza removeu 20 branches antigas. Cinco branches com trabalho/ativos ainda não integrados foram preservadas; as branches de lockfile e Node typings serão removidas após o PR de lockfile ser mesclado.

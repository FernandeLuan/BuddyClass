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

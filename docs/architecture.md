# Arquitetura do BuddyClass

## Decisão de produto

O desenvolvimento ativo é mobile-first. A plataforma Web permanece isolada e será uma fase própria; não se deve transformar as telas móveis em páginas desktop apenas esticando sua largura.

## Princípios

1. Plataforma privada para professor e alunos.
2. React, Vite e TypeScript no frontend; Supabase Auth, PostgreSQL e RLS no backend.
3. Identidade e matrículas são dados existentes e devem ser reutilizados. Não duplicar cadastro, ficha administrativa ou histórico cadastral dentro do módulo pedagógico.
4. Respostas, tentativas, preparação, correção e progresso são registros pedagógicos vinculados às matrículas.
5. O gabarito não pode ser enviado ao navegador do aluno.
6. A IA apenas sugere; a publicação final é sempre do professor.
7. Segredos de provedores ficam nos secrets das Edge Functions, nunca no frontend ou Git.
8. Manter custos adicionais recorrentes em R$0 salvo autorização explícita.

## Estrutura principal

- `src/app`: tipos e navegação.
- `src/components/ui`: botões, estados vazios e skeletons.
- `src/components/notifications`: central de notificações com contador e atualização Realtime.
- `src/components/mascot`: Buddy estático em WebP.
- `src/platform/mobile/layouts`: shell móvel e navegação.
- `src/platform/mobile/screens/admin`: dashboard, agenda, alunos, turmas, biblioteca e atividades.
- `src/platform/mobile/screens/student`: conteúdo liberado, respostas, tentativas e feedback.
- `src/platform/web`: shell desktop inicial; telas específicas ainda não entregues.
- `src/lib`: cliente Supabase, cache compartilhado e diagnóstico de erros.
- `supabase/migrations`: schema, segurança e RPCs versionados.
- `supabase/functions/suggest-evaluation`: assistência Gemini protegida por Auth.

## Fluxo pedagógico

1. O professor organiza curso, módulo e unidade na Biblioteca.
2. A unidade é liberada para uma turma já cadastrada.
3. O professor cria uma atividade e define a etapa (preparação, durante a aula, avaliação ou revisão) e o formato (vocabulário, tradução, frases, perguntas e respostas, listening, conversação etc.).
4. Cada item tem enunciado/contexto e gabarito privado separado em `activity_item_keys`.
5. O aluno visualiza atividades liberadas para uma matrícula ativa, responde cada item e envia uma tentativa.
6. O RPC `submit_student_response` valida usuário, matrícula, liberação e sequência de até três tentativas. Uma nova tentativa exige a publicação da avaliação anterior pelo professor.
7. A submissão de uma atividade na etapa `preparation` atualiza `student_preparations`.
8. O professor consulta pendentes, preparações e correções enviadas. Pode solicitar uma sugestão Gemini, editar e publicar.
9. A Edge Function devolve sugestão estruturada sem persistir ou publicar. A publicação é feita pelo professor.
10. O trigger cria uma notificação ao aluno quando o feedback do professor passa a publicado; o sino usa destinatário autenticado e Realtime.

O detalhe dos fluxos está em [pedagogical-workflow.md](pedagogical-workflow.md).

## Segurança e acesso

- Auth fornece a identidade; `profiles` determina o papel e RLS protege linhas.
- Novas contas recebem papel student por padrão; a conta de professor é promovida por procedimento administrativo seguro.
- O aluno não escreve diretamente em `student_responses` nem `student_preparations`; usa RPCs que validam a matrícula.
- `activity_item_keys` tem política RLS exclusiva do professor.
- Notificações são filtradas por `recipient_id` no cliente e por RLS no servidor.
- A função Gemini exige JWT válido e papel admin; a chave fica em `GEMINI_API_KEY`.
- O modelo atual no código é `gemini-3.8-flash`; erros transitórios 429/5xx recebem até três tentativas com espera progressiva.

## Migrations atuais

A sequência versionada contém:
- `202612120001_initial_schema.sql`
- `202612120002_student_access_hardening.sql`
- `202612120003_secure_student_mutations.sql`
- `202612130001_profiles_select_grant.sql`
- `202612130002_admin_operational_table_grants.sql`
- `202612130003_dashboard_query_indexes.sql`
- `202612130004_pedagogy_notifications.sql`
- `202612130006_pedagogical_workflow.sql`
- `202612130007_harden_feedback_and_submission_privileges.sql`
- `202612130008_activity_type_compatibility.sql`
- `202612130009_preparation_completion_and_notification_realtime.sql`
- `202612130010_recurrence_rule_grants.sql`
- `202612130011_activity_phase_and_attempt_lock.sql`
- `202612130012_activity_phase_default.sql`

O número 005 não está presente no histórico do diretório. A migration 012 foi aplicada ao projeto remoto pelo GitHub Actions; migrations anteriores também foram entregues pela mesma esteira.

## O que está implementado

- Dashboard do professor com métricas, próximas aulas e atalhos. Foi removido o banner de saudação sem conteúdo e os cards vazios.
- Agenda com sessões, recorrência semanal, remarcação e cancelamento individual.
- Biblioteca e liberação de unidade para turma.
- Atividades item a item, gabarito privado e fila de correção.
- Área do aluno com atividades liberadas, tentativas e feedback.
- Sugestão de IA no servidor e notificação automática após publicação.
- Cadastro administrativo do aluno não foi reconstruído nesta entrega.

## Limites ainda conhecidos

- A sugestão Gemini só funciona depois de definir `GEMINI_API_KEY` nos secrets do Supabase.
- O fluxo ainda precisa de testes reais com uma conta de professor e uma de aluno, inclusive negações RLS e bloqueio do gabarito.
- A central mostra as 20 notificações mais recentes; pode ser expandida com paginação.
- O histórico/lista de respostas do professor carrega as 150 submissões mais recentes; precisa de paginação para um volume maior.
- Materiais avançados dentro das unidades, financeiro completo, testes E2E, PWA e telas Web específicas continuam como etapas futuras.
- CI verde confirma TypeScript/Vite; não substitui teste visual em Safari/iPhone ou confirmação do deploy Cloudflare.

## Critério de conclusão

O produto só deve ser considerado pronto depois de validar os fluxos de professor e aluno com contas distintas, confirmar RLS em testes positivos/negativos, configurar a IA, verificar notificações em tempo real e conferir a aplicação publicada nos dispositivos-alvo.

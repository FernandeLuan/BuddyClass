# Auditoria técnica — BuddyClass

Atualização: 13/12/2026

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
- Assistência Gemini via Supabase Edge Function, apenas como sugestão. O professor continua responsável por editar e publicar.
- Trigger do banco cria notificação ao aluno somente depois da publicação do feedback do professor.
- Central de notificações com contador, marcação como lida, filtro por destinatário e atualização Realtime.
- Financeiro com lançamento manual de cobranças por aluno, acompanhamento de pendências, confirmação de pagamento e cancelamento; pagamentos registrados em `payment_records` por operação transacional.

## Segurança relevante

- O aluno não recebe os gabaritos; `activity_item_keys` tem RLS de professor.
- O aluno envia respostas por RPC validado; não tem permissão para inserir diretamente em `student_responses`.
- O RPC valida matrícula ativa, vínculo do módulo à turma, lote liberado e limite/sequência de tentativas.
- A notificação é gerada no banco e vinculada ao aluno da matrícula da resposta.
- O cliente consulta e altera somente notificações com `recipient_id` da sessão atual.
- A Edge Function valida JWT e papel admin. A chave Gemini fica em secret do Supabase.
- Sugestão da IA não publica feedback e não dispara notificação.

## Migrations e deploy

As migrations históricas permanecem versionadas para preservar a integridade do histórico Supabase. A migration `202612130023_unify_module_activity_model.sql` estabelece o schema ativo do fluxo de atividades por módulo e remove as estruturas legadas de unidades/preparações. A migration `202612130024_remove_demo_seed_data.sql` remove registros sintéticos identificados pelo marcador de seed, preservando contas e registros não-demo.

- A migration de consolidação do modelo atual é `202612130023_unify_module_activity_model.sql`; seu resultado remoto depende da conclusão do workflow de migrations.
- A Edge Function `suggest-evaluation` foi empacotada e publicada pela mesma esteira.
- O CI de produção executou `tsc -b && vite build` com sucesso no commit desta revisão.
- O workflow não confirma, por si só, que o frontend Cloudflare já está Ready/Active.

## Dependências para ativar a IA

Definir nos secrets do Supabase:

```sh
supabase secrets set GEMINI_API_KEY=SUA_CHAVE --project-ref SEU_PROJECT_ID
```

Opcional: definir `APP_ORIGIN` para restringir CORS ao domínio publicado do BuddyClass. A chave não deve ser colocada no frontend nem no Git. O código usa `gemini-3.8-flash`, porque `gemini-2.5-flash` foi retirado em 20/10/2026. A função tem até três tentativas com espera progressiva para falhas temporárias 429/5xx.

## Limitações e validações ainda necessárias

1. Não foi possível executar um fluxo ponta a ponta com credenciais reais e duas contas distintas nesta revisão.
2. Testar o bloqueio de gabarito com conta aluno e a permissão de consulta/correção com conta professor.
3. Testar atividade vinculada a módulo, liberação por lote, envio de respostas, limite de tentativas, feedback publicado e notificação gerada.
4. Confirmar o secret `GEMINI_API_KEY` no Supabase e gerar uma avaliação controlada em ambiente real.
5. Confirmar a publicação do frontend no Cloudflare.
6. Testar Realtime, responsividade e acessibilidade em Safari/iPhone.
7. A fila do professor limita a consulta às 150 respostas mais recentes; implementar paginação para um histórico maior.
8. A central de notificações exibe as 20 notificações mais recentes; implementar paginação conforme necessidade.
9. Configuração de planos/recorrências por aluno (`billing_profiles` e `billing_schedules`), geração automática de cobranças, testes E2E e telas Web específicas permanecem etapas futuras.

## Observação

Build e deploy automatizados passaram, mas isso não é prova de funcionamento ponta a ponta. O BuddyClass só deve ser chamado de pronto depois das validações de autorização, fluxo real de envio/correção e dispositivos-alvo.

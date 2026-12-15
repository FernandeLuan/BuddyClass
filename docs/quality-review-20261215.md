# Revisão técnica e funcional do Buddy Class

Data: 15/12/2026
Repositório: FernandeLuan/BuddyClass
Branch: fix/crud-parity-students-classes
PR: #41 — Completa edição de alunos e remoção de matrículas

## Parecer executivo

A arquitetura geral está adequada para a fase atual. Não recomendo reescrever a aplicação. O foco deve ser consolidar a arquitetura por domínio, fechar ciclos CRUD, padronizar formulários e preparar consultas para escala sem esconder histórico.

A implementação funcional de professor e aluno está em src/platform/mobile. A pasta src/platform/web é documentação reservada; não há uma aplicação desktop independente. Regras CSS mais largas na autenticação são responsividade, não um segundo produto.

## Alterações incluídas no PR

1. Desvinculação de aluno de turma com status withdrawn e ended_at; perfil, respostas, avaliações e histórico permanecem preservados.
2. Edição de nome e telefone de aluno. E-mail de login fica somente leitura no editor comum e exige fluxo administrativo próprio no Supabase Auth.
3. Centralização de consultas, mutações e Realtime de notificações em features/notifications/data.ts.
4. Movimentação da consulta do calendário mensal para features/classes/data.ts; o hook em lib agora trata somente cache.
5. Novo FormModal para padronizar título, descrição, campos, cancelamento, salvamento e loading em formulários administrativos.
6. Edição de cobranças pendentes, apenas valor e vencimento; pagamentos confirmados continuam imutáveis.
7. Edição de recorrências ativas para próximas cobranças. Cobranças já emitidas permanecem iguais.
8. Edição de horários recorrentes; somente sessões futuras agendadas são ajustadas, não sessões passadas ou concluídas.
9. Edição de encontro avulso com data, horário, duração e link Meet; só sessões agendadas podem ser atualizadas.
10. Padronização de formulários de aluno, turma, agenda, financeiro e criação/edição de curso/módulo.
11. Ampliação da validação estrutural da fronteira de dados para telas, layouts, componentes e utilitários.
12. Migration com RPCs de edição e índices restantes de activity_releases.

## Regras de integridade

- Cobranças pagas e payment_records não são editáveis.
- A edição de recorrência afeta gerações futuras; cobranças já geradas não mudam.
- A edição de horário recorrente afeta apenas encontros futuros ainda agendados.
- Atividades liberadas/respondidas não são sobrescritas; o professor deve duplicar para criar nova versão.
- Alunos com histórico dependente não devem ser excluídos fisicamente; inativar acesso e retirar matrícula preserva integridade.
- A exclusão física de turma depende das FKs. Quando não for permitida, encerrar/inativar a turma é a alternativa operacional.

## Arquitetura e pastas

- src/app: navegação, sessão e tipos da aplicação.
- src/components: primitives e componentes reutilizáveis.
- src/features: consultas, mutações e regras por domínio.
- src/lib: cache, configuração do cliente e infraestrutura.
- src/platform/mobile: shells, telas e estilos do produto ativo.
- src/platform/web: documentação futura, sem runtime ativo.
- supabase/migrations e supabase/functions: banco versionado e função de convite.

A fronteira de dados foi melhorada: calendário e notificações saíram de hooks/componentes e foram para features. Auth e bootstrap global continuam exceções explícitas.

## Banco de dados e desempenho

Contagens atuais: 4 perfis, 3 alunos, 1 turma, 2 matrículas, 3 cursos, 2 módulos, 7 atividades, 70 itens, 2 respostas, 10 notificações, 1 cobrança e zero recorrências/encontros.

Não há evidência de excesso de gravações na interface mobile. Os maiores lotes de POST/DELETE nos logs vêm de processos de QA/seed/cleanup. O carregamento da fila de correção é agrupado, e o dashboard usa contagens no banco.

Riscos de escala: financeiro sem paginação, lista completa de alunos disponíveis no detalhe da turma, catálogo de atividades sem paginação, fila de correção limitada a 150 e notificações limitadas a 20. A próxima evolução deve ser busca no servidor e paginação por cursor/range, não reduzir limites e esconder registros.

pg_stat_statements não estava instalado, e não foi executado EXPLAIN ANALYZE com volume representativo. A avaliação não é benchmark.

## Segurança e Advisor

Advisor atual: 17 funções SECURITY DEFINER acessíveis a authenticated, 17 sobreposições de policies permissivas, 3 FKs sem índice e 7 índices sem uso observado. Nenhuma função listada foi reportada como executável por anon.

A nova migration adiciona índices para activity_releases.activity_id e activity_releases.released_by. payment_settings.updated_by permanece sem índice por ser tabela singleton. Índices sem uso não foram removidos devido ao baixo volume/tráfego. Proteção contra senhas vazadas permanece desativada e precisa ser ligada manualmente no Supabase Auth.

As novas RPCs financeiras usam SECURITY INVOKER e RLS; não ampliam a lista de funções SECURITY DEFINER.

## Validação e publicação

PR #41 está aberto e mergeable, mas não mesclado nem publicado. A migration nova ainda não foi aplicada em produção.

Os três workflows do commit mais recente — validação, integração Supabase local e mobile E2E — terminaram em failure antes de iniciar etapas, sem runner atribuído e sem logs detalhados. A causa exata permanece indeterminada; o consumo de Actions excedeu a franquia incluída, mas isso, isoladamente, não prova o motivo do bloqueio. Não declarar build, pgTAP ou E2E aprovados. A validação local e o roteiro de publicação manual estão documentados em `docs/manual-release.md`.

## Preparação para publicação manual

- `npm run deploy` agora executa `npm run build` antes de `wrangler deploy`, evitando publicação de uma pasta `dist/` desatualizada.
- Foi adicionado `npm run deploy:dry-run` para validar build e bundle Wrangler sem publicar.
- Os workflows de deploy Cloudflare e migrations Supabase ficaram restritos a `workflow_dispatch`; o merge em `main` não inicia mais essas duas alterações de produção automaticamente.
- A migration `20261215180000_editable_finance_and_recurrences.sql` continua pendente em produção e deve ser conferida com `supabase db push --dry-run --remote=...` antes da aplicação.
- A causa da falha do Cloudflare Workers Builds não pôde ser lida pela conexão atual. A validação com Wrangler local continua obrigatória antes de publicar.

## Próximas prioridades

1. Executar localmente `npm ci`, `npm test`, `npm run build` e `npm run deploy:dry-run`; corrigir qualquer erro apresentado antes da publicação.
2. Implementar paginação e busca no servidor para financeiro, alunos por turma e fila de correção.
3. Habilitar leaked-password protection em Auth e revisar as policies sobrepostas com testes de regressão.
4. Medir uso real com pg_stat_statements ou logs agregados após aumentar o volume representativo.
5. Criar E2E de escrita para edição, desvinculação, recorrência e preservação do histórico.

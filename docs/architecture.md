# Arquitetura do Buddy Class

## Diretriz de plataforma

O desenvolvimento ativo é **mobile-first e, nesta fase, somente mobile**. O runtime atual importa telas e shell exclusivamente de \`src/platform/mobile\`. A pasta \`src/platform/web\` contém apenas documentação reservada: a implementação Web ainda não começou e não existe shell, rota, tela ou CSS Web ativo.

Não adaptar telas mobile para desktop com simples alargamento ou breakpoints. A fase Web começa do zero, separadamente, depois de validar os fluxos móveis. Compartilhar apenas domínio, tipos, acesso a dados e componentes realmente neutros entre plataformas.

## Estrutura

- \`src/app\`: tipos de domínio e definições de navegação compartilhadas.
- \`src/components\`: primitives de UI, feedback, mascote e notificações.
- \`src/lib\`: cliente Supabase, cache em memória por usuário, consultas reutilizáveis e diagnóstico de erros.
- \`src/platform/mobile/layouts\`: shell e navegação inferior mobile.
- \`src/platform/mobile/screens/admin\`: Início, Alunos, Turmas, Atividades, Financeiro e Mais.
- \`src/platform/mobile/screens/student\`: área do aluno, atividades, tentativas e devolutivas.
- \`src/platform/mobile/styles\`: estilos específicos do shell e experiência móvel.
- \`src/platform/web\`: somente documentação de planejamento; implementação reservada para a segunda fase.
- \`supabase/migrations\`: schema, políticas RLS, índices e RPCs versionados.
- \`supabase/functions\`: somente o envio de convites por `invite-student`; não há integração com IA ou provedor de modelos.

## Fluxos atuais

### Professor

- Início: calendário mensal, seleção de dia, criação de encontro, reagendamento individual e cancelamento.
- Alunos: lista, busca, filtro por situação, convite por e-mail e ativação/inativação de acesso.
- Turmas: cadastro e visão das turmas; o acesso fica em Mais no mobile.
- Atividades: perguntas abertas em inglês, gabarito privado, fila de correção e liberação de até quatro atividades por lote/turma.
- Financeiro: cobranças individuais, busca/filtro, confirmação de pagamento e cancelamento; o formulário de cobrança abre em modal.
- Notificações: leitura por destinatário, atualização manual e Realtime.
- Correção: exclusivamente manual; o professor define resultado e feedback e só então publica. Não há chamada a IA, API de modelo ou função de sugestão.

### Aluno

- O acesso depende de perfil provisionado e matrícula ativa.
- O aluno responde cada item individualmente em inglês.
- O RPC \`submit_student_response\` valida identidade, matrícula, liberação e limite de tentativas.
- Gabaritos em \`activity_item_keys\` não são retornados ao navegador do aluno.
- Apenas devolutivas publicadas ficam visíveis ao aluno.

## Modelo de atividades

- Toda atividade pertence a um módulo por `activities.module_id`.
- O professor cria a atividade com título, orientações, perguntas abertas e, opcionalmente, respostas de referência privadas.
- O módulo precisa estar vinculado à turma em `class_modules`.
- A distribuição é controlada por `activity_release_batches` e `activity_release_batch_items`. Um lote contém de uma a quatro atividades e permanece invisível até o professor liberá-lo.
- A área do aluno consulta apenas atividades ativas, incluídas em lote liberado para uma turma em que o aluno possui matrícula ativa.
- Não existe fluxo separado de preparação pré-aula, banco de palavras, tradução ou liberação de unidades.
- As estruturas antigas de unidade, versão, seção, materiais e preparação foram removidas pela migration `202612130023_unify_module_activity_model.sql`. As migrations históricas permanecem versionadas para preservar a trilha de evolução, mas não representam o schema ativo.

## Consultas, cache e banco

- O frontend usa Supabase Auth e PostgreSQL com RLS; consultas e mutações dependem das políticas e grants versionados.
- Chaves do cache são isoladas por usuário autenticado e invalidadas após mutações relacionadas.
- O calendário consulta um intervalo mensal por \`starts_at\`, ordena pelo horário e limita o retorno a 500 sessões.
- A fila administrativa carrega no máximo 150 respostas recentes; precisa de paginação antes de crescer.
- A central carrega as 5 notificações mais recentes; a tela de notificações pode receber paginação no futuro.
- Relacionamentos muitos-para-um do PostgREST são tratados como objeto; relacionamentos um-para-muitos são tratados como arrays.

## Segurança

- \`profiles.role\` define admin/aluno; clientes não podem promover a própria função.
- Convites são emitidos pela Edge Function \`invite-student\`; autenticar com Google sem convite não cria um perfil Buddy Class.
- Mutação de resposta do aluno usa RPC com \`SECURITY DEFINER\`, validação de matrícula e search_path restrito.
- O gabarito fica protegido por RLS em \`activity_item_keys\`.
- Confirmação e cancelamento de cobrança usam RPCs que validam papel admin e bloqueiam a linha da cobrança durante a transação.

## Migrations

O diretório contém a sequência aplicada pelo workflow de banco, incluindo as migrations de schema inicial, hardening de acesso, fluxo pedagógico, convites, financeiro e lotes de atividades. O número \`202612130005\` está ausente historicamente; isso não impede a sequência das migrations existentes.

O workflow `.github/workflows/supabase-migrations.yml` executa `supabase db push` para migrations pendentes, publica apenas `invite-student` e remove, de forma idempotente, a antiga função `suggest-evaluation` e o secret `GEMINI_API_KEY`. A migration `202612150001_remove_legacy_rpc_and_index_foreign_keys.sql` remove o RPC legado sem consumidor e adiciona índices aos caminhos de consulta verificados. A validação local de TypeScript/Vite não substitui testes contra o projeto Supabase remoto.

## Limites conhecidos

- A suíte pgTAP em `supabase/tests/rls_and_workflows.test.sql` cobre permissões positivas/negativas, matrícula, liberação, respostas, tentativas, feedback, notificações e financeiro. Ela é executada pelo workflow `.github/workflows/database-integration.yml` com Supabase local.
- Os testes E2E públicos cobrem o build candidato e o smoke de login da produção. Os testes autenticados de professor/aluno continuam como especificação reutilizável, mas só executam com `E2E_ENVIRONMENT=isolated` e uma URL Supabase não produtiva. Os fluxos de escrita e RLS (resposta, correção item a item, tentativas parciais, notificações e financeiro) são cobertos pela suíte pgTAP local.
- A fila de correção (150) e o histórico de cobranças ainda precisam de paginação incremental; as notificações mostram 5 itens no sino.
- A fase Web não começou; a pasta reservada contém apenas documentação e não deve receber fluxos agora.


## Revisão arquitetural — 13/12/2026

### Ajustes concluídos nesta etapa

- A folha de estilos de componentes e a folha de layouts foram movidas para `src/platform/mobile/styles`; estilos globais ficaram em `src/styles`.
- O carregamento de CSS preserva a ordem anterior de cascata, com um único ponto de entrada mobile.
- A tela que coordena Início, Atividades e Financeiro do aluno foi renomeada de `StudentHomePage` para `StudentAreaPage`, refletindo sua responsabilidade real.
- Foram removidos os exports não utilizados `DashboardSkeleton` e `FormSkeleton`, seus estilos exclusivos e estilos do antigo botão textual de vínculo de módulos.
- Foram consolidadas regras mobile que já eram integralmente substituídas pelo conjunto canônico dos cards triplos e pelo dimensionamento atual dos botões.

### Achados que permanecem como dívida técnica

1. **Camada de dados centralizada por domínio:** consultas e mutações de atividades, turmas, agenda, dashboard, financeiro e diretório/aluno estão em `src/features/*`. As telas de negócio não importam o cliente Supabase diretamente. Login, recuperação de senha e ciclo global de sessão permanecem como exceções intencionais.
2. **Componentes de tela grandes:** as telas de Atividades, Turmas e Financeiro concentram formulários, tabelas, modais e regras de fluxo em arquivos únicos. Extrair por fluxo de negócio quando houver alteração, sem fragmentar componentes visuais pequenos.
3. **Cobertura automatizada:** o CI executa testes unitários, TypeScript estrito, validação estrutural de CSS e build. O workflow de integração inicia Supabase efêmero, aplica migrations, valida fixtures isoladas e executa pgTAP de RLS e fluxos. Playwright valida o build candidato em PR e o smoke público de produção; não há seed, contas artificiais nem escrita automatizada no banco de produção.
4. **Instalação em transição:** os workflows preferem `npm ci` quando o lockfile existe e mantêm fallback para `npm install` até a geração automatizada e revisão do `package-lock.json`.
5. **Consultas de histórico limitadas:** a fila de correção carrega 150 respostas e as notificações 20 registros; implementar paginação quando o volume justificar.

## Revisão de consultas — 14/12/2026

### Padrões corretos que devem ser mantidos

- O dashboard usa contagens `head: true` para métricas; não baixa linhas apenas para contar.
- O calendário administrativo consulta por intervalo mensal e tem limite de 500 encontros.
- O calendário do aluno restringe por turmas matriculadas, mês selecionado e limite de 300 encontros.
- O carregamento pedagógico do aluno começa pelas matrículas ativas e pelos lotes liberados; não baixa o catálogo inteiro de atividades.
- A fila administrativa busca 150 respostas e carrega atividades, matrículas, avaliações, itens e gabaritos em consultas agrupadas. Não é um N+1 por resposta.

### Riscos de escala identificados

- O dashboard financeiro administrativo carrega cobranças, alunos e recorrências ativas sem paginação; o frontend pode atingir o limite global de linhas da API (configurado em 1.000).
- O financeiro do aluno carrega todo o histórico de cobranças e seus pagamentos em consultas por aluno, também sem paginação.
- O detalhe de turma carrega a lista inteira de alunos ativos para filtrar a busca no navegador.
- O catálogo pedagógico carrega cursos, módulos, atividades, lotes e vínculos inteiros; aceitável no volume inicial, mas deve ganhar filtros/paginação quando crescer.
- A fila de correção limita a 150 respostas e notificações a 20; esses limites são explícitos, mas não há paginação incremental na interface.

Esses pontos não devem ser resolvidos aplicando limites menores e escondendo histórico. A evolução correta é busca no servidor, paginação por cursor/range e, para totais financeiros, consultas agregadas no banco. Não foi executado `EXPLAIN ANALYZE` no banco remoto nesta revisão; a análise acima considera o código e os filtros usados, não medições de produção.

### Organização de acesso a dados

As operações de domínio estão centralizadas em `src/features/*/data.ts` e `src/features/students/learning.ts`. As telas mobile cuidam de estado de interface, validação de formulário, confirmação, feedback e navegação; não executam consultas ou mutações do Supabase. A exceção fica restrita às telas de autenticação e ao `src/App.tsx`, que gerencia sessão e perfil global. O script `scripts/validate-architecture.mjs` verifica essa fronteira no build para impedir regressões. Não foi criado diretório de repositórios adicional.

### O que foi deliberadamente preservado

- Migrations Supabase históricas, pois são a trilha de evolução do banco e não código morto.
- A pasta `src/platform/web`, que é uma fronteira de produto documentada para a fase futura, não um módulo ativo.
- Assets em `public/images` cujo uso não foi comprovadamente obsoleto.
- Contratos de tabelas, RPCs, policies RLS e fluxos de professor/aluno.

## Compartilhamento entre professor e aluno — revisão de 17/12/2026

- `AdminAppShell` e `StudentAppShell` permanecem separados, com navegação, rotas e telas específicas de cada perfil.
- Ambos reutilizam o mesmo cliente Supabase, providers de idioma/tema, primitives de UI, feedback, mascote e componentes neutros, como notificações e configurações.
- Regras e consultas de domínio vivem em `src/features/*`; as telas não devem importar o cliente Supabase diretamente. O script `scripts/validate-architecture.mjs` aplica essa fronteira no build.
- A separação visual não é a fronteira de segurança: RLS e RPCs validam identidade, papel, matrícula e liberação no banco.

## Consultas — pontos de atenção observados

- `getDashboardSummary` consulta contagens do dia/alunos e depois pagina todas as respostas e avaliações publicadas para calcular pendências em JavaScript. Isso cresce com todo o histórico; a evolução recomendada é uma agregação/RPC no Postgres.
- `getFinanceDashboard` carrega cobranças e planos ativos sem paginação; `getStudentFinanceData` carrega o histórico financeiro completo por aluno. Ambos precisam de paginação por cursor quando o volume subir, sem esconder registros com limites menores.
- `getActivityResponsesData` agrupa leituras relacionadas em paralelo e evita N+1, mas limita o conjunto administrativo às 150 respostas mais recentes.
- `getActivityBuilderData` carrega catálogos de cursos/módulos/atividades/vínculos em consultas paralelas; está aceitável para o volume atual, mas não é uma listagem paginada.
- O cache em `src/lib/queryCache.ts` deduplica requisições em andamento e separa entradas por usuário autenticado. Deve continuar sendo invalidado após mutações e troca de conta.

## Atualização arquitetural e de desempenho — 21/12/2026

- Todas as telas mobile carregam com `React.lazy`; a sessão e o perfil usam o componente neutro `AppBootstrap`, separado do formulário de login. O fallback dentro dos shells usa variante compacta.
- O início do aluno e a aba Turma usam `get_student_dashboard_context()`, que devolve contexto da turma, materiais autorizados, ofensiva e contadores agregados. Perguntas, respostas completas, avaliações e feedback por questão só são carregados quando a aba Atividades é aberta.
- O conteúdo de questões e o formulário de atividade do aluno foram extraídos para `screens/student/components/StudentActivity.tsx`.
- O dashboard administrativo usa `get_admin_dashboard_summary()`; pendências são agregadas no PostgreSQL, sem transferir todo o histórico para o navegador.
- O modal de correção do professor e o editor de chamada foram extraídos para componentes focados nas respectivas áreas.
- O cache do resumo do aluno é invalidado quando feedback é recebido/lido e quando uma atividade é enviada.
- O validador arquitetural também verifica direção de dependências, separação de telas por perfil e carregamento lazy. Os estilos continuam organizados por responsabilidade, mas a consolidação das regras duplicadas é gradual para preservar a cascata mobile.

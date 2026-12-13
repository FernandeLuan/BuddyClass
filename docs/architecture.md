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
- \`supabase/functions\`: convites e assistência de IA no servidor.

## Fluxos atuais

### Professor

- Início: calendário mensal, seleção de dia, criação de encontro, reagendamento individual e cancelamento.
- Alunos: lista, busca, filtro por situação, convite por e-mail e ativação/inativação de acesso.
- Turmas: cadastro e visão das turmas; o acesso fica em Mais no mobile.
- Atividades: perguntas abertas em inglês, gabarito privado, fila de correção e liberação de até quatro atividades por lote/turma.
- Financeiro: cobranças individuais, busca/filtro, confirmação de pagamento e cancelamento; o formulário de cobrança abre em modal.
- Notificações: leitura por destinatário, atualização manual e Realtime.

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
- A central carrega as 20 notificações mais recentes; pode receber paginação no futuro.
- Relacionamentos muitos-para-um do PostgREST são tratados como objeto; relacionamentos um-para-muitos são tratados como arrays.

## Segurança

- \`profiles.role\` define admin/aluno; clientes não podem promover a própria função.
- Convites são emitidos pela Edge Function \`invite-student\`; autenticar com Google sem convite não cria um perfil Buddy Class.
- Mutação de resposta do aluno usa RPC com \`SECURITY DEFINER\`, validação de matrícula e search_path restrito.
- O gabarito fica protegido por RLS em \`activity_item_keys\`.
- Confirmação e cancelamento de cobrança usam RPCs que validam papel admin e bloqueiam a linha da cobrança durante a transação.
- A chave de IA fica nos secrets da Edge Function, nunca no frontend ou Git.

## Migrations

O diretório contém a sequência aplicada pelo workflow de banco, incluindo as migrations de schema inicial, hardening de acesso, fluxo pedagógico, convites, financeiro e lotes de atividades. O número \`202612130005\` está ausente historicamente; isso não impede a sequência das migrations existentes.

O workflow \`.github/workflows/supabase-migrations.yml\` executa \`supabase db push\` para migrations pendentes quando arquivos de migration ou Edge Functions mudam. A validação local de TypeScript/Vite não substitui testes contra o projeto Supabase remoto.

## Limites conhecidos

- Testes E2E e testes automatizados positivos/negativos de RLS ainda precisam ser adicionados.
- Testar com contas distintas de professor e aluno, especialmente bloqueio de acesso sem convite e proteção do gabarito.
- A fila de correção (150) e notificações (20) ainda precisam de paginação para volumes maiores.
- A fase Web não começou; o shell existente é apenas estrutura reservada e não deve receber fluxos agora.


## Revisão arquitetural — 13/12/2026

### Ajustes concluídos nesta etapa

- A folha de estilos de componentes e a folha de layouts foram movidas para `src/platform/mobile/styles`; estilos globais ficaram em `src/styles`.
- O carregamento de CSS preserva a ordem anterior de cascata, com um único ponto de entrada mobile.
- A tela que coordena Início, Atividades e Financeiro do aluno foi renomeada de `StudentHomePage` para `StudentAreaPage`, refletindo sua responsabilidade real.
- Foram removidos os exports não utilizados `DashboardSkeleton` e `FormSkeleton`, seus estilos exclusivos e estilos do antigo botão textual de vínculo de módulos.
- Foram consolidadas regras mobile que já eram integralmente substituídas pelo conjunto canônico dos cards triplos e pelo dimensionamento atual dos botões.

### Achados que permanecem como dívida técnica

1. **Camada de dados acoplada às telas:** as páginas de Atividades, Turmas, Financeiro e área do Aluno executam consultas e mutações Supabase diretamente. O destino recomendado é extrair, por domínio, consultas e comandos para `features/*/data` e manter a tela focada em estado de interação e apresentação.
2. **Componentes de tela grandes:** as telas de Atividades, Turmas e Financeiro concentram formulários, tabelas, modais e regras de fluxo em arquivos únicos. A extração deve ocorrer por fluxo (catálogo, publicação, correção, cobrança), não por fragmentos visuais genéricos.
3. **Cobertura automatizada insuficiente:** o CI executa TypeScript e build Vite, mas não há suíte de testes unitários, integração ou E2E no repositório. Antes de extrair as mutações Supabase, criar testes para permissões de professor/aluno, matrícula, liberação por lote, respostas, correções e financeiro.
4. **Instalação não determinística:** não há `package-lock.json` versionado, e os workflows usam `npm install`. Gerar e revisar o lockfile antes de migrar para `npm ci`.
5. **Consultas de histórico limitadas:** a fila de correção carrega 150 respostas e as notificações 20 registros; implementar paginação quando o volume justificar.

### O que foi deliberadamente preservado

- Migrations Supabase históricas, pois são a trilha de evolução do banco e não código morto.
- A pasta `src/platform/web`, que é uma fronteira de produto documentada para a fase futura, não um módulo ativo.
- Assets em `public/images` cujo uso não foi comprovadamente obsoleto.
- Contratos de tabelas, RPCs, policies RLS e fluxos de professor/aluno.

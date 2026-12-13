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

## Compatibilidade com dados pedagógicos antigos

As atividades novas são vinculadas diretamente a uma turma por \`activities.class_id\` e não dependem da Biblioteca. O schema e a tela do aluno ainda preservam leitura de atividades antigas ligadas a unidades liberadas (\`unit_versions\` / \`unit_releases\`) para não perder histórico já existente.

Por isso, as tabelas antigas de cursos, módulos, unidades e liberações continuam no banco por compatibilidade. Não devem ser removidas apenas por limpeza de frontend; qualquer descarte exige levantamento de registros, plano de migração e migration destrutiva revisada.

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

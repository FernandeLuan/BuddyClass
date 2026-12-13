# Buddy Class

Plataforma privada de apoio às aulas de inglês, com áreas separadas para professor e aluno.

## Escopo do produto

- Gestão de alunos, turmas e matrículas.
- Agenda e links de Google Meet.
- Biblioteca pedagógica com módulos e unidades.
- Preparações, atividades, respostas e feedback.
- Acompanhamento de progresso.
- Gestão financeira manual por aluno.
- Notificações internas.

O Buddy Class não hospeda videochamadas nem armazena materiais pedagógicos pesados. Esses recursos são referenciados por links externos.

## Stack

- React 19 + Vite 8 + TypeScript
- Supabase Auth + PostgreSQL + Row Level Security
- Cloudflare Workers Static Assets
- GitHub Actions para validação de build e TypeScript

## Desenvolvimento local

Requisitos: Node.js 22+ e npm.

\`\`\`bash
npm install
npm run dev
npm run build
\`\`\`

Copie \`.env.example\` para \`.env.local\` e preencha as variáveis somente quando o projeto Supabase estiver configurado. Nunca versione credenciais.

## Arquitetura mobile-first

O produto está sendo desenvolvido primeiro para celular. A aplicação mobile ativa fica em \`src/platform/mobile\`, com telas, layout e estilos próprios. A plataforma Web fica isolada em \`src/platform/web\` e terá suas telas específicas em uma fase posterior.

Estrutura principal:

- \`src/app\`: tipos e metadados de navegação.
- \`src/components\`: componentes globais, skeletons, feedback e mascote.
- \`src/platform/mobile\`: telas e navegação da primeira plataforma.
- \`src/platform/web\`: shell e estilos Web, reservados para a segunda fase.
- \`src/lib\`: cliente Supabase.
- \`src/styles\`: tokens e estilos verdadeiramente compartilhados.

O mobile usa scroll do documento, safe areas e navegação inferior. A composição Web não deve ser criada esticando os componentes de celular.

## Buddy

O Buddy usa uma única imagem WebP de alta qualidade em `public/images/buddy-mascot.webp`, compartilhada entre cabeçalho, telas e carregamento. Não usa Canvas, WebGL, Three.js ou animações.

## Banco de dados e deploy

As migrations ficam em `supabase/migrations/` e são aplicadas automaticamente pelo workflow `Apply Supabase migrations`. O pipeline também publica a Edge Function `suggest-evaluation` quando há alterações em `supabase/functions/**`.

A sequência atual contém as migrations `202612120001`–`202612120003` e `202612130001`–`202612130004`, `202612130006`–`202612130012`. O número 005 não existe no histórico versionado. A migration mais recente, `202612130012_activity_phase_default.sql`, foi aplicada ao projeto Supabase remoto; a Edge Function também foi publicada pelo workflow com o código atualizado.


## Primeiro acesso do professor

O cadastro público fica desabilitado. Novos usuários são criados com papel \`student\` por segurança. Para configurar o primeiro professor:

1. Crie a identidade em Supabase Dashboard → Authentication → Users.
2. Confirme o e-mail conforme a configuração do Auth.
3. Execute no SQL Editor o script \`supabase/operations/01-promote-initial-admin.sql\`, substituindo o placeholder pelo e-mail usado no Auth.
4. Verifique se \`profiles.role\` ficou como \`admin\`.
5. Entre no Buddy Class com essa conta.

Instruções completas em [docs/supabase-setup.md](docs/supabase-setup.md). Não exponha service_role, senha do banco ou Access Token no frontend ou no Git.

## Custo

Manter custo recorrente adicional em R$0. Não ativar serviços pagos, upgrades ou add-ons sem aprovação explícita.

## Estado atual

O mobile já tem os fluxos pedagógicos principais:
- Biblioteca para organizar curso, módulo, unidade e liberar conteúdo a turmas existentes.
- Atividades com etapa pedagógica separada do formato e itens individuais de vocabulário, frases ou resposta livre.
- Gabarito e critérios de correção em tabela separada, com acesso restrito ao professor.
- Área de aprendizagem do aluno, vinculada às matrículas ativas existentes, com respostas por item, até três tentativas e histórico pedagógico.
- Preparação pré-aula marcada como concluída quando o aluno envia a atividade.
- Fila do professor com pendentes, correções enviadas e preparações recebidas para consulta antes/durante a aula.
- Sugestão de correção com Gemini no servidor; o professor revisa e publica.
- Notificação criada automaticamente quando o professor publica a correção e exibida no sino da conta do aluno.

O fluxo não recria cadastro, ficha administrativa ou histórico cadastral de alunos. Ele reutiliza identidade e matrículas já existentes no BuddyClass.

A Edge Function usa `gemini-3.8-flash`. Para habilitar a assistência por IA, configure `GEMINI_API_KEY` nos secrets do Supabase. A correção manual continua disponível sem essa chave. A chamada de IA não publica o feedback e não notifica o aluno: somente o envio confirmado pelo professor faz isso.

O CI de produção (TypeScript + Vite) e o workflow de migrations/deploy da Edge Function passaram no commit atual. Ainda faltam teste ponta a ponta com duas contas reais, verificação de RLS positiva/negativa, confirmação visual do deploy Cloudflare e inspeção em Safari/iPhone. Financeiro completo e telas Web específicas continuam pendentes.

Consulte [docs/architecture.md](docs/architecture.md) e [docs/STATUS-AUDIT.md](docs/STATUS-AUDIT.md) para o desenho técnico e o estado confirmado.

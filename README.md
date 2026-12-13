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
- \`src/components\`: componentes globais, skeletons, feedback e mascote 3D.
- \`src/platform/mobile\`: telas e navegação da primeira plataforma.
- \`src/platform/web\`: shell e estilos Web, reservados para a segunda fase.
- \`src/lib\`: cliente Supabase.
- \`src/styles\`: tokens e estilos verdadeiramente compartilhados.

O mobile usa scroll do documento, safe areas e navegação inferior. A composição Web não deve ser criada esticando os componentes de celular.

## Buddy

O Buddy usa uma única imagem WebP de alta qualidade em `public/images/buddy-mascot.webp`, compartilhada entre cabeçalho, páginas e carregamento. O componente mantém dimensões proporcionais e texto alternativo configurável. Não usa Canvas, WebGL ou animações, reduzindo peso e complexidade.

## Banco de dados

Migrations versionadas em \`supabase/migrations\`:

1. \`202612120001_initial_schema.sql\`
2. \`202612120002_student_access_hardening.sql\`
3. \`202612120003_secure_student_mutations.sql\`

As seis migrations versionadas estão aplicadas ao projeto Supabase remoto. A migration `202612130003_dashboard_query_indexes.sql` adicionou índices de apoio e foi aplicada automaticamente pelo workflow Apply Supabase migrations (run 49057338722). Novas migrations na branch main são aplicadas automaticamente pelo GitHub Actions.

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

O aplicativo mobile contém os fluxos pedagógicos de biblioteca, preparação, atividades, envio item a item, fila de correção, sugestão de IA no servidor, publicação pelo professor e notificação interna ao aluno. A experiência do aluno mostra apenas atividades liberadas para suas matrículas ativas e mantém o histórico das tentativas pedagógicas.

O cadastro e a ficha administrativa do aluno não são recriados nesta entrega. O fluxo usa as identidades, perfis e matrículas existentes; a área de aprendizagem é separada do histórico administrativo.

A IA usa Gemini pela Edge Function do Supabase. Configure GEMINI_API_KEY nos secrets do projeto antes de utilizar a sugestão de correção. Sem essa chave, a correção manual continua disponível e a função responde com erro de configuração.

Ainda exigem validação do ambiente: deploy da função e do frontend, teste ponta a ponta com professor e aluno reais, testes RLS positivos/negativos e inspeção em Safari/iPhone. O financeiro completo e as telas específicas Web continuam como etapas futuras.

Consulte [docs/architecture.md](docs/architecture.md) e [docs/STATUS-AUDIT.md](docs/STATUS-AUDIT.md) para o desenho técnico e o estado confirmado.

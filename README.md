# Buddy Class

Plataforma privada de apoio às aulas de inglês, com áreas separadas para professor e aluno.

## Escopo do produto

- Gestão de alunos, turmas e matrículas.
- Agenda e links de Google Meet.
- Organização pedagógica por cursos e módulos.
- Atividades cadastradas pelo professor, respostas dos alunos e feedback.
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
- \`src/components\`: primitives e componentes React reutilizáveis, feedback, navegação e mascote.
- \`src/platform/mobile/screens/admin\`: telas do professor.
- \`src/platform/mobile/screens/student\`: telas e fluxos do aluno.
- \`src/platform/mobile/screens/auth\`: login e recuperação de senha.
- \`src/platform/mobile/layouts\`: shells e navegação por perfil.
- \`src/platform/mobile/styles\`: componentes, layouts e estilos específicos do mobile.
- \`src/platform/web\`: documentação de uma plataforma futura; ainda não há implementação Web.
- \`src/lib\`: cliente Supabase, cache de consultas e utilitários.
- \`src/styles\`: tokens, base e estilos globais compartilháveis.

O mobile usa scroll do documento, safe areas e navegação inferior. A composição Web não deve ser criada esticando os componentes de celular.

## Buddy

O Buddy usa uma única imagem WebP de alta qualidade em `public/images/buddy-mascot-english-v3.webp`, referenciada pelo componente compartilhado `src/components/mascot/BuddyMascot.tsx`. Não usa Canvas, WebGL, Three.js ou animações.

## Banco de dados e deploy

As migrations ficam em `supabase/migrations/` e devem ser aplicadas de forma revisada antes da publicação do frontend. Durante a preparação desta entrega, os workflows de deploy e migrations ficam disponíveis apenas por execução manual; o roteiro de produção está em [docs/manual-release.md](docs/manual-release.md). Edge Functions do produto: `invite-student`, `calendar-feed` e `send-web-push`. Nenhuma integração de IA é usada pelo produto. O workflow de QA com seed, contas artificiais e `service_role` em produção foi removido; fixtures de integração existem somente no Supabase local/efêmero do CI.

A migration `202612130023_unify_module_activity_model.sql` consolida o modelo ativo em atividades vinculadas a módulos e liberadas por lote, removendo tabelas, colunas e RPCs legados de unidades/preparações. A migration `202612130024_remove_demo_seed_data.sql` remove apenas usuários, turmas, módulos, respostas e registros financeiros sintéticos do seed de demonstração. As migrations históricas permanecem versionadas para preservar o histórico do Supabase; elas não representam o schema ativo nem requisitos do produto.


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
- Organização de cursos e módulos, com vínculo dos módulos às turmas.
- Atividades cadastradas pelo professor em módulos, com perguntas e respostas de referência privadas.
- Gabarito e critérios de correção em tabela separada, com acesso restrito ao professor.
- Área do aluno vinculada às matrículas ativas: exibe somente atividades liberadas pelo professor para suas turmas, permite responder às perguntas, acompanhar correções e consultar até três tentativas.
- Fila do professor para acompanhar respostas pendentes, correções publicadas e o histórico de devolutivas.
- Notificação criada automaticamente quando o professor publica a correção e exibida no sino da conta do aluno.

O fluxo não recria cadastro, ficha administrativa ou histórico cadastral de alunos. Ele reutiliza identidade e matrículas já existentes no BuddyClass. Atividades são criadas no módulo pelo professor, montadas em lotes de até quatro por turma e só aparecem ao aluno depois da liberação.

A correção é exclusivamente manual: o professor analisa a resposta, define o resultado e escreve o feedback antes de publicar. Não há integração com IA ou provedor externo de modelos.

A limpeza de IA foi concluída no frontend, no repositório e no projeto Supabase: a função `suggest-evaluation` e o secret `GEMINI_API_KEY` foram removidos pelo workflow em 14/12/2026. As telas Web específicas continuam fora do escopo desta fase.

Consulte [docs/architecture.md](docs/architecture.md), [docs/STATUS-AUDIT.md](docs/STATUS-AUDIT.md) e [docs/manual-release.md](docs/manual-release.md) para o desenho técnico, a auditoria e o procedimento de publicação.


## Manutenção e qualidade

- [Arquitetura](docs/architecture.md)
- [Testes e qualidade](docs/testing.md)
- [Padrões de engenharia](docs/engineering-standards.md)
- [Governança do repositório](docs/repository-governance.md)
- [Auditoria técnica](docs/STATUS-AUDIT.md)
- [Auditoria de desempenho e segurança](docs/performance-audit.md)

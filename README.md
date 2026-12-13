# Buddy Class

Plataforma privada de apoio às aulas de inglês, com áreas separadas para professor e aluno.

## Escopo do MVP

- Gestão de alunos, turmas e matrículas.
- Agenda de aulas e links do Google Meet.
- Biblioteca pedagógica organizada em módulos e unidades.
- Preparações, atividades, respostas e feedback.
- Acompanhamento de progresso.
- Gestão financeira manual por aluno.
- Notificações internas e painel de saúde do sistema.

O Buddy Class não hospeda videochamadas nem armazena materiais pedagógicos pesados. Esses recursos serão referenciados por links externos.

## Stack

- React 19 + Vite 8 + TypeScript
- Three.js + React Three Fiber + Drei para o mascote tridimensional
- Componentes globais de interface, skeletons e estados de carregamento
- Supabase (PostgreSQL, Auth e Row Level Security)
- Cloudflare Workers Static Assets
- GitHub Actions para validação de build e TypeScript

## Desenvolvimento local

Requisitos: Node.js 22+ e npm.

```bash
npm install
npm run dev
npm run build
```

Copie `.env.example` para `.env.local` e preencha as variáveis somente quando o projeto Supabase estiver configurado. Nunca versione credenciais.

## Banco de dados

Migrações versionadas em `supabase/migrations`:

1. `202612120001_initial_schema.sql` — estrutura inicial dos domínios e políticas RLS.
2. `202612120002_student_access_hardening.sql` — restringe conteúdo pedagógico às unidades liberadas.
3. `202612120003_secure_student_mutations.sql` — valida submissões e conclusão de preparações por funções controladas.

Há somente uma migração com a versão `202612120001`; uma migração duplicada e conflitante foi removida. As três migrações foram aplicadas ao projeto Supabase remoto pelo workflow Apply Supabase migrations em 13/12/2026. Consulte docs/STATUS-AUDIT.md para limitações de validação.

Antes de aplicar em produção, concluir a revisão das políticas RLS e executar testes positivos e negativos com contas de administrador, aluno ativo e aluno inativo. Não cadastrar dados reais de alunos antes dessa validação.

O primeiro administrador deve ser provisionado por operação confiável no banco, após criar a identidade do proprietário no Supabase Auth. O papel nunca pode ser definido por metadados controlados pelo usuário nem por cadastro público.

## Segurança

- Autenticação via Supabase Auth.
- Autorização no banco com RLS; esconder elementos na interface não é controle de acesso.
- Papel de administrador protegido contra autoelevação.
- Nunca colocar chave `service_role`, senhas ou dados reais de alunos no frontend ou no Git.
- Dados de produção não devem ser armazenados no repositório.

## Custo

O projeto deve permanecer em serviços gratuitos, sem contratar planos, habilitar add-ons pagos ou gerar custos recorrentes sem aprovação explícita. Limites e disponibilidade devem ser verificados antes da configuração de produção.

## Arquitetura de interface

O frontend está organizado por responsabilidade:
- src/app: tipos e metadados de navegação.
- src/components: componentes compartilhados, feedback, skeletons e mascote 3D.
- src/features: páginas de autenticação, professor e aluno.
- src/layouts: shell mobile e shell desktop independentes.
- src/lib: cliente Supabase.
- src/styles: tokens, base, componentes, layouts e regras responsivas.

O shell mobile usa cabeçalho compacto e navegação inferior fixa. O shell desktop usa sidebar e topbar. Os dois compartilham páginas e lógica de domínio quando apropriado, mas não tentam forçar a mesma composição visual.

O Buddy é uma cena 3D procedural em Three.js/React Three Fiber. Ele acompanha o ponteiro, pisca e pode acenar e exibir uma fala ao toque/clique. O WebP antigo permanece como fallback de WebGL.

## Estado atual

Foi implementado login Supabase Auth, recuperação de sessão, validação do perfil/role, listagem de alunos, criação/listagem de turmas e agendamento/listagem de encontros. As migrations estão aplicadas no projeto remoto, mas ainda faltam testes ponta a ponta de Auth/RLS e configuração verificada das variáveis no ambiente de publicação.

Ainda faltam convites seguros de alunos, matrículas, biblioteca pedagógica, liberação de unidades, atividades/correções, financeiro, notificações e experiência completa do aluno. O Worker publicado anteriormente ainda precisa receber o novo build e ser verificado. Build verde não significa que todos os fluxos de produto estejam prontos.

Consulte docs/architecture.md e docs/STATUS-AUDIT.md para a arquitetura e a auditoria atualizadas.

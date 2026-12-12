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

- React 19 + Vite + TypeScript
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

Há somente uma migração com a versão `202612120001`; uma migração duplicada e conflitante foi removida. As migrações ainda **não foram aplicadas ao projeto Supabase remoto**.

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

## Estado atual

Foi implementado login Supabase Auth, recuperação de sessão, validação do perfil/role, listagem de alunos, criação/listagem de turmas e agendamento/listagem de encontros. Essas telas dependem de migrations aplicadas e variáveis Supabase configuradas; não há validação de ponta a ponta no banco remoto.\n\nAinda faltam convites seguros de alunos, matrículas, biblioteca pedagógica, liberação de unidades, atividades/correções, financeiro, notificações, experiência completa do aluno, testes de RLS e testes de fluxo. A URL do Worker publicada anteriormente não foi atualizada nem verificada após estas mudanças.

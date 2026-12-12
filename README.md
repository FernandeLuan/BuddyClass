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

As migrações versionadas ficam em `supabase/migrations`.

A migração inicial `202612120001_core_identity_classes.sql` cria perfis, perfis de estudante, turmas, matrículas, funções auxiliares e políticas RLS. Ela está **no repositório, mas ainda não foi aplicada** ao projeto Supabase remoto. Revise e aplique pelo SQL Editor antes de conectar dados reais.

Depois de criar a conta do proprietário no Supabase Auth, o primeiro administrador deve ser provisionado manualmente no banco, conforme o comentário final da migração. Não permita que um usuário se promova a administrador pela interface ou por metadados de cadastro.

## Segurança

- Autenticação via Supabase Auth.
- Autorização no banco com RLS; esconder elementos na interface não é controle de acesso.
- Papel de administrador protegido contra autoelevação.
- Nunca colocar chave `service_role`, senhas ou dados reais de alunos no frontend ou no Git.
- Dados de produção não devem ser armazenados no repositório.

## Custo

O projeto deve permanecer em serviços gratuitos, sem contratar planos, habilitar add-ons pagos ou gerar custos recorrentes sem aprovação explícita. Limites e disponibilidade devem ser verificados antes da configuração de produção.

## Estado atual

A interface administrativa inicial foi reconstruída e o build foi validado pelo GitHub Actions. As telas de domínio ainda são estados vazios de interface: autenticação, persistência, convites, agenda, conteúdo, atividades, financeiro e notificações ainda não estão funcionais. A integração com o banco remoto não está ativa.

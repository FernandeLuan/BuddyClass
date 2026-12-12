# Buddy Class!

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

- React + Vite + TypeScript
- Supabase (PostgreSQL, Auth e Row Level Security)
- Cloudflare Pages
- PWA
- Playwright

## Regras de custo

O projeto deve permanecer em serviços gratuitos, sem contratar planos, habilitar add-ons pagos ou gerar custos recorrentes sem aprovação explícita. Limites e disponibilidade dos planos devem ser verificados antes da configuração de produção.

## Desenvolvimento

Requisitos: Node.js LTS e npm.

```bash
npm install
npm run dev
```

Copie `.env.example` para `.env.local` e preencha apenas quando houver um projeto Supabase configurado. Nunca versione credenciais.

## Segurança

- Autenticação pelo Supabase Auth.
- Autorização no banco com RLS; esconder elementos na interface não é controle de acesso.
- O papel de administrador não pode ser concedido pelo próprio usuário.
- Nenhuma chave `service_role`, senha ou dado real de aluno deve ir para o frontend ou para o Git.
- O repositório é privado; dados de produção continuam fora dele.

## Estado

Fundação inicial em construção. Migrações e políticas devem ser revisadas e testadas antes de aplicar em um projeto Supabase real.

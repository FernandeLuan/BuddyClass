# Arquitetura do Buddy Class

## Princípios

1. Plataforma privada para gestão das aulas de inglês do professor.
2. React, Vite e TypeScript no frontend; Supabase Auth/PostgreSQL/RLS no backend.
3. Domínio, acesso a dados e autorização não dependem do layout.
4. Mobile e desktop têm shells, navegação e composição próprios; páginas e serviços são compartilhados.
5. Mobile usa rolagem do documento, navegação inferior fixa e respeito às safe areas. Não criar rolagem vertical dupla.
6. Estados de carregamento usam skeletons proporcionais ao conteúdo e o Buddy 3D quando a espera envolve autenticação ou carregamento da aplicação.
7. Acessibilidade: foco visível, semântica, feedback com aria-live/aria-busy, alvos de toque confortáveis e suporte a prefers-reduced-motion.
8. Nenhum serviço pago ou custo recorrente adicional sem aprovação explícita.
9. Nenhum segredo, chave service_role ou dado real de aluno no frontend ou Git.

## Arquitetura do frontend

    src/
      app/                 # metadados de navegação e tipos
      components/
        ui/                # Button, EmptyState, Skeletons
        feedback/          # MascotLoading e feedback
        mascot/            # BuddyMascot3D
      features/
        auth/              # login e identidade
        admin/pages/       # páginas do professor
        student/           # experiência do aluno
      layouts/
        MobileAppShell.tsx # cabeçalho compacto e bottom navigation
        DesktopAppShell.tsx# sidebar, topbar e área de trabalho
      lib/                 # cliente Supabase
      styles/
        tokens.css         # design tokens
        base.css           # reset e acessibilidade
        components.css     # componentes compartilhados
        layouts.css        # shells mobile e desktop
        responsive.css     # breakpoints e reduced motion
        index.css          # ponto único de importação

## Separação mobile/web

- Abaixo de 1024px, o app usa o shell mobile: cabeçalho compacto, navegação inferior com cinco destinos, conteúdo em coluna, formulários de uma coluna e safe area inferior.
- A partir de 1024px, o app usa shell desktop: sidebar persistente, topbar e área de trabalho com largura controlada.
- A navegação compartilha metadados, mas a composição visual não é forçada a ser igual.
- Páginas e regras de domínio são reutilizadas quando apropriado.
- Autorização nunca depende do layout; RLS continua sendo a autoridade.

## Componentes globais

- Button: variantes e estado isLoading padronizados.
- EmptyState: estados vazios consistentes.
- Skeleton, DashboardSkeleton, ListSkeleton e FormSkeleton: carregamento local com aria-busy.
- MascotLoading: autenticação e carregamento da aplicação com o Buddy.
- BuddyMascot3D: cena Three.js via React Three Fiber, com fallback para ambientes sem WebGL.
- Design tokens: paleta azul/ciano, superfícies, sombras, tipografia, raios e breakpoints centralizados.

## Buddy 3D

O personagem é gerado proceduralmente em Three.js; não é uma imagem 2D animada. Elementos: corpo branco e azul, visor com olhos luminosos, headphones ciano, capelo, bandeira britânica estilizada e livro. Interações implementadas:
- rastreamento suave do ponteiro;
- piscar e flutuação;
- aceno de braço ao tocar/clicar;
- balão de fala acionado pelo usuário;
- respeito a prefers-reduced-motion;
- renderização sob demanda em usos pequenos e não interativos;
- WebP anterior apenas como fallback se WebGL não estiver disponível.

## Supabase e segurança

- Supabase Auth é a fonte de identidade.
- O frontend utiliza somente a chave publicável com RLS.
- Chave service_role e tokens administrativos ficam fora do navegador.
- O perfil determina o papel do usuário, mas a autorização real é validada por RLS e funções controladas.
- Convites e criação de usuários precisam de operação confiável no servidor; nunca usar Auth Admin no navegador.
- Migrations aplicadas ao projeto remoto por GitHub Actions. Mudanças novas no esquema devem ser versionadas em supabase/migrations.

## Banco de dados

Migrations versionadas:
1. 202612120001_initial_schema.sql — esquema inicial, tabelas, índices, funções, triggers e políticas RLS.
2. 202612120002_student_access_hardening.sql — leitura de conteúdo limitada às unidades liberadas e mutações de aluno.
3. 202612120003_secure_student_mutations.sql — RPCs controladas para submissões e conclusão de preparação.

As três migrations foram aplicadas no projeto Supabase BuddyClass via GitHub Actions em 13/12/2026. O sucesso confirma a aplicação do SQL, mas não substitui testes funcionais de autenticação, RLS e fluxos reais.

## Infraestrutura e custo

- GitHub privado para código e CI.
- Cloudflare Workers Static Assets para o frontend.
- Supabase para Auth e PostgreSQL.
- Serviços externos fornecem links de Google Meet e hospedagem de materiais.
- Manter custo recorrente adicional em R$0; não ativar planos, add-ons ou serviços pagos sem autorização.

## Próximos domínios a implementar

1. Provisionamento seguro de alunos e convites.
2. Matrículas e vínculo aluno/turma.
3. Biblioteca de cursos, módulos, unidades, versões e materiais.
4. Recorrência, cancelamentos, liberação de unidades e calendário.
5. Área completa do aluno: aulas, conteúdo, preparação, atividades e progresso.
6. Correção, tentativas, feedback e histórico.
7. Financeiro individual por aluno.
8. Notificações e preferências.
9. Testes de componente, fluxos, RLS positiva/negativa e acessibilidade.
10. PWA, deploy atualizado e verificação em dispositivos reais.

## Critério de conclusão

O produto só pode ser declarado pronto quando os fluxos do professor e do aluno estiverem completos, dados persistirem no Supabase, RLS passar por testes positivos e negativos, a versão estiver publicada e os fluxos principais forem verificados em dispositivos móveis e desktop.

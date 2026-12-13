# Arquitetura do Buddy Class

## Decisão de produto

O desenvolvimento é **mobile-first**. A primeira experiência entregue é a do celular; a plataforma Web será construída em uma segunda fase, com pasta, layout, estilos e telas próprios. Não transformar a interface mobile em uma versão desktop apenas aumentando a largura.

## Princípios

1. Aplicação privada para professor e alunos convidados.
2. React, Vite e TypeScript no frontend; Supabase Auth/PostgreSQL/RLS no backend.
3. Tipos, acesso a dados, segurança e regras de domínio não dependem do layout.
4. Mobile e Web ficam em diretórios separados. Reutilizar somente componentes e regras realmente comuns.
5. Mobile usa rolagem do documento, navegação inferior fixa e safe areas; não criar rolagem vertical dupla.
6. Carregamentos locais usam skeletons; autenticação e início de sessão usam o Buddy 3D.
7. Acessibilidade: foco visível, feedback semântico, aria-live/aria-busy, alvos de toque confortáveis e prefers-reduced-motion.
8. Manter custo recorrente adicional em R$0; nenhum plano, add-on ou serviço pago sem aprovação explícita.
9. Nunca expor service_role, segredo, senha ou dados reais de alunos no frontend ou no Git.

## Estrutura atual

    src/
      app/
        navigation.ts       # tipos de navegação, destinos e metadados
        types.ts            # tipos usados pelas telas e pelo app
      components/
        ui/                  # Button, EmptyState e Skeletons
        feedback/            # MascotLoading
        mascot/              # BuddyMascot3D
      platform/
        mobile/
          screens/
            auth/            # Login e recuperação de senha
            admin/           # Início, alunos, agenda, turmas, mais
            student/         # entrada da área do aluno
          layouts/            # shell e bottom navigation
          styles/             # estilos exclusivos da experiência mobile
        web/
          screens/            # reservadas para a segunda fase
          layouts/            # shell desktop inicial, isolado do mobile
          styles/             # estilos exclusivos da Web
      lib/
        supabase.ts           # cliente Supabase
      styles/
        tokens.css            # design tokens
        base.css              # reset e acessibilidade
        components.css        # componentes compartilhados
        layouts.css           # layouts das páginas comuns
        responsive.css        # movimento e regras transversais
        index.css             # ponto único de estilos globais

## Plataforma Mobile — fase ativa

- Esta é a composição usada atualmente, inclusive enquanto a versão Web completa não é construída.
- Telas e fluxos ficam em \`src/platform/mobile/screens\`.
- Navegação inferior, safe areas, login e breakpoints ficam em \`src/platform/mobile/styles/mobile.css\`.
- Shell com cabeçalho compacto, bottom navigation e rolagem do documento.
- Formulários em coluna e campos adequados para teclado de celular.
- Priorizar testes em 320, 375, 390 e 430 px.

## Plataforma Web — segunda fase

- Estrutura isolada em \`src/platform/web\`.
- Existe um shell desktop inicial com sidebar/topbar e CSS próprio.
- As telas específicas para Web ainda não foram implementadas. O shell não deve ser confundido com uma versão desktop completa.
- Após estabilizar os fluxos móveis, implementar páginas Web independentes e responsivas, sem alterar a composição mobile.

## Componentes globais

- Button: variantes e estado de carregamento padronizados.
- EmptyState: estados sem conteúdo.
- Skeleton, DashboardSkeleton, ListSkeleton e FormSkeleton: placeholders com aria-busy.
- MascotLoading: carregamento global de autenticação e perfil.
- BuddyMascot3D: cena procedural Three.js via React Three Fiber; não é um PNG ou WebP animado.

## Buddy 3D

O Buddy foi reconstruído com proporções compactas e sem faixas/cordões atravessando o rosto. Elementos da cena: cabeça branca arredondada, visor escuro com olhos ciano, fones laterais, capelo centralizado com um único tassel lateral, corpo branco/azul, bandeira britânica no peito, livro e botas azuis.

Interações:
- acompanha o ponteiro com movimento suave;
- pisca e flutua;
- acena ao toque/clique;
- alterna balão de fala;
- respeita prefers-reduced-motion;
- cena WebGL tem fallback visual CSS, não reutiliza o mascote rasterizado antigo.

O personagem ainda é procedural, construído com geometrias Three.js; não é um modelo esculpido em Blender nem possui rigging avançado.

## Autenticação e primeiro professor

- Cadastro público desabilitado.
- Novas identidades criadas em Supabase Auth recebem perfil \`student\` por padrão via trigger \`handle_new_user()\`.
- Para o professor proprietário, criar a identidade em Authentication → Users e promover a conta em SQL Editor usando \`supabase/operations/01-promote-initial-admin.sql\`.
- O login mostra erros mais específicos, oferece solicitação de redefinição de senha e tem uma tela para definir a nova senha após o link.
- Uma conta que autentica como aluno agora informa explicitamente que entrou com papel student; ela não recebe acesso ao painel de professor automaticamente.

## Segurança e banco de dados

- Supabase Auth é a fonte de identidade.
- O frontend usa somente a chave publicável com RLS.
- Chave service_role e tokens administrativos ficam fora do navegador.
- O perfil indica o papel; RLS e funções controladas permanecem a autoridade.
- Convites/criação de alunos futuros precisam de operação confiável no servidor; nunca usar Auth Admin no navegador.
- Migrations versionadas:
  1. \`202612120001_initial_schema.sql\`
  2. \`202612120002_student_access_hardening.sql\`
  3. \`202612120003_secure_student_mutations.sql\`

As três migrations foram aplicadas ao projeto Supabase remoto por GitHub Actions (execução 49044489843, success). Ainda faltam testes funcionais positivos e negativos de Auth/RLS com identidades separadas.

## Infraestrutura e custo

- GitHub privado para código e CI.
- Cloudflare Workers Static Assets para o frontend.
- Supabase para Auth e PostgreSQL.
- Google Meet e materiais pedagógicos são referenciados por links externos.
- Sem custos recorrentes adicionais sem aprovação.

## Próximas entregas

1. Validar primeiro acesso do professor e publicar a versão mobile corrigida.
2. Completar provisionamento/convites de alunos e matrículas.
3. Biblioteca: cursos, módulos, unidades, versões e materiais.
4. Agenda com recorrência, cancelamentos e liberação de unidades.
5. Área funcional do aluno: aulas, conteúdo liberado, preparação, atividades e progresso.
6. Correção, tentativas, feedback e histórico.
7. Financeiro individual e notificações.
8. Testes automatizados de componente, fluxo, Auth/RLS e acessibilidade.
9. PWA, testes físicos e observabilidade.
10. Iniciar telas específicas da Web após estabilizar o mobile.

## Critério de conclusão

O produto só pode ser declarado pronto quando os fluxos de professor e aluno estiverem completos, dados persistirem no Supabase, RLS passar por testes positivos e negativos e a versão atualizada estiver publicada e verificada nos dispositivos alvo.

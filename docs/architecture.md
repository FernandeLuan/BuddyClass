# Arquitetura do Buddy Class

## Decisão de produto

O desenvolvimento é **mobile-first**. A primeira experiência entregue é a do celular; a plataforma Web será construída em uma segunda fase, com pasta, layout, estilos e telas próprios. Não transformar a interface mobile em uma versão desktop apenas aumentando a largura.

## Princípios

1. Aplicação privada para professor e alunos convidados.
2. React, Vite e TypeScript no frontend; Supabase Auth/PostgreSQL/RLS no backend.
3. Tipos, acesso a dados, segurança e regras de domínio não dependem do layout.
4. Mobile e Web ficam em diretórios separados. Reutilizar somente componentes e regras realmente comuns.
5. Mobile usa rolagem do documento, navegação inferior fixa e safe areas; não criar rolagem vertical dupla.
6. Carregamentos locais usam skeletons; o Buddy estático aparece apenas nos estados globais de autenticação/carregamento.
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
        mascot/              # BuddyMascot (WebP estático)
      platform/
        mobile/
          screens/
            auth/            # Login e recuperação de senha
            admin/           # Início, alunos, agenda, turmas, biblioteca e atividades
            student/         # atividades liberadas, submissões e feedback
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
- BuddyMascot: imagem WebP estática compartilhada entre as telas, cabeçalho e carregamento.

## Buddy

O mascote usa uma única imagem WebP estática em `public/images/buddy-mascot.webp`. O componente `BuddyMascot` é compartilhado entre cabeçalho, telas, login e loading; mantém a proporção nativa da arte e permite uso decorativo sem duplicar anúncios a leitores de tela. Não há Canvas, WebGL, Three.js ou animações.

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
- Esta entrega não recria cadastro, ficha administrativa ou histórico do aluno. O fluxo pedagógico consome os perfis e as matrículas já existentes.
- A chave do provedor de IA fica somente nos secrets de Edge Functions, nunca no navegador.
- Migrations versionadas:
  1. \`202612120001_initial_schema.sql\`
  2. \`202612120002_student_access_hardening.sql\`
  3. \`202612120003_secure_student_mutations.sql\`

As seis migrations estão aplicadas ao projeto Supabase remoto. A última migration de índices foi aplicada pelo workflow GitHub Actions (run 49057338722, success). Ainda faltam testes funcionais positivos e negativos de Auth/RLS com identidades separadas.

## Fluxo pedagógico implementado

- Biblioteca: professor organiza curso, módulo e unidade; uma unidade nova recebe sua primeira versão.
- Liberação: um RPC valida o papel de administrador, vincula o módulo à turma e publica a unidade para matrículas ativas.
- Preparação e atividades: professor cria atividades com itens individuais de vocabulário, frases ou respostas livres. O gabarito fica em tabela separada, visível somente ao professor.
- Submissão: o aluno vê apenas as atividades liberadas, responde cada item e envia pelo RPC validado, com limite de três tentativas sequenciais.
- Preparação: a submissão de uma atividade do tipo preparation marca a conclusão em student_preparations automaticamente.
- Correção: o professor vê as respostas e pode solicitar uma sugestão à IA. A IA não publica nem notifica; o professor revisa e confirma.
- Feedback: publicar uma avaliação do professor grava published_at e o trigger cria uma notificação idempotente para o aluno dono da matrícula.
- Notificações: o sino consulta somente o destinatário autenticado; eventos novos são atualizados por Supabase Realtime.
- Configuração de IA em docs/pedagogical-workflow.md.

## Infraestrutura e custo

- GitHub privado para código e CI.
- Cloudflare Workers Static Assets para o frontend.
- Supabase para Auth e PostgreSQL.
- Google Meet e materiais pedagógicos são referenciados por links externos.
- Sem custos recorrentes adicionais sem aprovação.

## Próximas entregas

1. Validar o fluxo pedagógico completo com duas contas reais e distintas.
2. Configurar a chave Gemini nos secrets de Supabase e confirmar deploy da Edge Function.
3. Verificar Realtime e notificações em Safari/iPhone.
4. Completar materiais e recursos ricos dentro das unidades.
5. Evoluir agenda para recorrência, cancelamentos e histórico de encontros.
6. Completar financeiro individual.
7. Automatizar testes de interface, integração, Auth/RLS, acessibilidade e tentativas.
8. PWA, testes físicos, observabilidade e hardening.
9. Criar as telas específicas Web depois de estabilizar a experiência mobile.

## Critério de conclusão

O produto só pode ser declarado pronto quando os fluxos de professor e aluno estiverem completos, dados persistirem no Supabase, RLS passar por testes positivos e negativos e a versão atualizada estiver publicada e verificada nos dispositivos alvo.

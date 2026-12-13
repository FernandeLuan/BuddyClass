# Auditoria técnica — Buddy Class

Atualização: 2026-12-13

## Estado confirmado no repositório

- React 19 + Vite 8 + TypeScript; mascote estático em WebP, sem renderização WebGL.
- Login Supabase Auth, recuperação de sessão, mensagens de erro específicas, solicitação de redefinição e tela para salvar nova senha após o link.
- A leitura de perfil distingue erro de RLS, perfil ausente e autenticação concluída.
- Novas contas recebem papel student por padrão. Existe script SQL separado para promover o primeiro professor depois de criar a identidade no Supabase Auth.
- As seis migrations estão aplicadas no Supabase. 202612130003_dashboard_query_indexes.sql foi aplicada automaticamente pelo GitHub Actions (run 49057338722, success).
- Professor: listagem de alunos, criação/listagem de turmas e criação/listagem de encontros.
- Estrutura mobile-first separada em src/platform/mobile e pasta Web isolada em src/platform/web.
- Mobile é a experiência atualmente ativa. Web tem shell desktop inicial, mas as telas específicas ainda não estão implementadas.
- Componentes globais: Button, EmptyState, skeletons de dashboard/lista/formulário e MascotLoading.
- Buddy usa uma única imagem WebP de alta qualidade partilhada entre cabeçalho, telas e loading; a arte não depende de Three.js/WebGL.
- CI GitHub Actions executa npm run build (TypeScript e Vite).

## Estado da revisão técnica — 13/12/2026

- Cache em memória compartilhado entre as páginas, com isolamento por usuário, deduplicação de consultas e invalidação segura de requisições em andamento.
- Refresh do token de autenticação não limpa o perfil do mesmo usuário nem deve reabrir o loading global.
- Painel usa contagens exatas no banco e busca o nome das turmas na própria consulta de próximos encontros.
- Índices de apoio adicionados por migration versionada em `supabase/migrations/202612130003_dashboard_query_indexes.sql`.
- Títulos das telas padronizados, sem breadcrumbs e descrições repetidas; formulário de data/hora limita a largura e usa fonte de 16 px no mobile.
- O build automatizado confirma compilação TypeScript/Vite; ainda são necessários testes E2E reais de Auth/RLS e inspeção em iPhone/Safari.

## Referência visual/UX

CasaDoOleiro foi consultado como referência de experiência, sem reutilizar autenticação, backend, banco ou regras:
- navegação inferior específica para celular;
- scroll do documento sem rolagem dupla;
- shell mobile distinto da estrutura Web;
- skeletons reutilizáveis com aria-busy/shimmer;
- estados de carregamento locais e globais;
- preferência por reduced motion e transições com fallback imediato.

## Pendências externas e bloqueios

- Primeiro professor: criar a identidade em Supabase Authentication → Users e executar o script \`supabase/operations/01-promote-initial-admin.sql\` com o e-mail correspondente.
- O trigger do banco cria novos perfis como student. Uma conta sem promoção admin autentica como aluno e não acessa a gestão.
- Variáveis VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY ainda precisam ser confirmadas no ambiente de build/publicação.
- O build React/Vite da revisão funcional passou no GitHub Actions (run 49057741981, success). O Worker/Cloudflare e a renderização ainda precisam de verificação visual em Safari/iPhone.
- Nenhum teste ponta a ponta foi executado com contas reais distintas contra Auth/RLS.
- Web ainda não recebeu suas próprias telas; é uma segunda fase.

## Correções e otimizações incorporadas ao main

- Migração de grants SQL para student_profiles, classes, class_sessions, student_responses e evaluation_attempts, mantendo RLS ativa.
- Atualização do nome de exibição do perfil administrador para Luan.
- Mensagens de erro das páginas administrativas passam a mostrar código, mensagem, detalhes e hint retornados pelo Supabase.
- Dashboard carrega aulas de hoje, alunos ativos, respostas pendentes e próximos encontros.
- Navegação inferior mobile compacta ao rolar para baixo e expande ao rolar para cima.
- Campos de data e horário separados, limitados à largura disponível e com fonte de 16 px para evitar zoom automático no Safari/iOS.
- Cache compartilhado por usuário, com atualização em segundo plano e proteção contra respostas antigas após invalidação.
- Refresh de token da mesma conta não limpa o perfil nem reinicia o carregamento global.
- Dashboard com contagens exatas no PostgreSQL e consultas reduzidas; índices de apoio aplicados.
- Componente Buddy consolidado em uma única imagem WebP estática; dependências Three.js removidas.

## Funcionalidades pedagógicas incluídas nesta entrega

- Biblioteca para criar curso, módulo e unidade e liberar conteúdo para turmas existentes.
- Atividades com itens individuais e gabaritos privados por item.
- Área de aprendizagem do aluno vinculada às matrículas ativas já existentes; sem novo cadastro ou ficha administrativa.
- Respostas por item e até três tentativas sequenciais, controladas pelo RPC do banco.
- Preparação pré-aula marca student_preparations quando submetida.
- Fila de correção individual, sugestão Gemini no servidor, revisão e publicação pelo professor.
- Trigger gera notificação somente após feedback do professor ser publicado.
- Central de notificações filtrada pelo destinatário, com atualização Realtime.
- Dashboard administrativo sem saudação genérica nem cards vazios de preparação/alunos.

## Pendências e validação externa

1. Configurar GEMINI_API_KEY em Supabase Functions Secrets; não há chave no repositório e a IA não funciona até essa configuração.
2. Confirmar deploy de suggest-evaluation e do frontend Cloudflare.
3. Executar testes ponta a ponta com contas reais distintas: aluno matriculado, professor, envio, bloqueio do gabarito, correção, publicação e notificação.
4. Testar RLS positiva e negativa, Realtime e comportamento em Safari/iPhone.
5. Completar materiais avançados das unidades, histórico pedagógico por aula e navegação direta da notificação para a devolutiva.
6. Agenda com recorrência, cancelamento e histórico de encontros.
7. Financeiro individual.
8. Testes automatizados, acessibilidade, desempenho, PWA e telas específicas Web.

## Segurança e custo

- Não habilitar cadastro público.
- Nunca colocar service_role/secret key no navegador ou Git.
- Não cadastrar alunos reais até testar RLS com contas distintas.
- Manter custo adicional recorrente em R$0; não ativar planos ou serviços pagos sem aprovação.
- Build verde não comprova integração real nem conclusão do produto.

## Critério de conclusão

O Buddy Class só poderá ser declarado pronto quando os fluxos do professor e aluno estiverem completos, os dados persistirem no Supabase, RLS passar por testes, a versão atualizada estiver publicada e os fluxos principais forem verificados em celulares e navegadores desktop.


## Deploy

O workflow GitHub manual redundante foi removido. Cloudflare Workers Builds permanece conectado à branch main e é a rota oficial de build/deploy; confirmar Ready/Active no painel do Cloudflare após os commits recentes.

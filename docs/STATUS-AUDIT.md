# Auditoria técnica — Buddy Class

Atualização: 2026-12-13

## Estado confirmado no repositório

- React 19 + Vite 8 + TypeScript; Three.js + React Three Fiber + Drei para a cena 3D.
- Login Supabase Auth, recuperação de sessão, mensagens de erro específicas, solicitação de redefinição e tela para salvar nova senha após o link.
- A leitura de perfil distingue erro de RLS, perfil ausente e autenticação concluída.
- Novas contas recebem papel student por padrão. Existe script SQL separado para promover o primeiro professor depois de criar a identidade no Supabase Auth.
- As cinco migrations estão aplicadas no Supabase. 202612130002_admin_operational_table_grants.sql foi aplicada automaticamente pelo GitHub Actions em 13/12/2026 (run 49050862096, success).
- Professor: listagem de alunos, criação/listagem de turmas e criação/listagem de encontros.
- Estrutura mobile-first separada em src/platform/mobile e pasta Web isolada em src/platform/web.
- Mobile é a experiência atualmente ativa. Web tem shell desktop inicial, mas as telas específicas ainda não estão implementadas.
- Componentes globais: Button, EmptyState, skeletons de dashboard/lista/formulário e MascotLoading.
- Buddy 3D procedural com visor, olhos ciano, fones, capelo centralizado, tassel lateral, bandeira no peito, livro e botas. A captura mobile compartilhada ainda mostra artefatos da versão publicada anteriormente; a nova build precisa ser publicada e inspecionada.
- CI GitHub Actions executa npm run build (TypeScript e Vite).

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
- O build React/Vite está verde no GitHub Actions (run 49050862073, success). O Worker/Cloudflare e o novo mascote ainda precisam de verificação visual no Safari/iPhone após o build conectado ao GitHub.
- Nenhum teste ponta a ponta foi executado com contas reais distintas contra Auth/RLS.
- Web ainda não recebeu suas próprias telas; é uma segunda fase.

## Correções preparadas e aguardando aplicação/publicação

- Migração de grants SQL para student_profiles, classes, class_sessions, student_responses e evaluation_attempts, mantendo RLS ativa.
- Atualização do nome de exibição do perfil administrador para Luan.
- Mensagens de erro das páginas administrativas passam a mostrar código, mensagem, detalhes e hint retornados pelo Supabase.
- Dashboard carrega aulas de hoje, alunos ativos, respostas pendentes e próximos encontros.
- Navegação inferior mobile compacta ao rolar para baixo e expande ao rolar para cima.
- Campo datetime-local restringido à largura disponível no Safari/iOS.

## Funcionalidades ainda pendentes

1. Convites seguros e provisionamento de contas de alunos.
2. Matrículas e gestão de vínculo aluno/turma.
3. Biblioteca: cursos, módulos, unidades, versões e materiais.
4. Recorrência, edição/cancelamento de aulas e liberação de unidades.
5. Área completa do aluno.
6. Atividades, submissões, tentativas, correção e feedback.
7. Financeiro e notificações.
8. Testes automatizados de interface, integração e autorização positiva/negativa.
9. Testes de acessibilidade, responsividade, desempenho 3D e PWA.
10. Deploy e validação em dispositivos físicos.
11. Construção das telas da plataforma Web depois da fase mobile.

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

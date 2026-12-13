# Auditoria técnica — Buddy Class

Atualização: 2026-12-13

## Estado confirmado no repositório

- React 19 + Vite 8 + TypeScript, com dependências Three.js / React Three Fiber para a cena do mascote.
- Cliente Supabase configurado por variáveis de ambiente.
- Login por e-mail/senha com Supabase Auth, recuperação de sessão, leitura de perfil e logout.
- Papel admin/aluno separado pelo perfil.
- As três migrations SQL estão versionadas e foram aplicadas ao projeto Supabase remoto por GitHub Actions em 13/12/2026. A execução Apply Supabase migrations terminou com success.
- Professor: listagem de alunos, criação/listagem de turmas e criação/listagem de encontros.
- Arquitetura de frontend dividida em app, components, features, layouts, lib e styles.
- Shell mobile próprio com bottom navigation, safe areas e rolagem do documento.
- Shell desktop próprio com sidebar e topbar, sem esticar a navegação mobile.
- Componentes compartilhados: Button, EmptyState, skeletons de dashboard/lista/formulário e MascotLoading.
- BuddyMascot3D procedural em Three.js/React Three Fiber, com visor, olhos luminosos, headphones, capelo, bandeira estilizada e livro; interações com ponteiro, blink, aceno e fala.
- CI GitHub Actions executa npm run build (TypeScript e Vite).

## Referência visual/UX

O repositório CasaDoOleiro foi consultado como referência, sem copiar autenticação, backend, banco ou regras:
- navegação inferior e composição mobile ajustadas especificamente para telas estreitas;
- separação entre shell mobile e desktop;
- rolagem do documento no celular, sem scroll containers aninhados;
- skeletons reutilizáveis com aria-busy e shimmer;
- carregamento global controlado, estados locais e preferência por reduced motion;
- transições de navegação com fallback imediato.

## Dependências externas ainda não verificadas

- Variáveis VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no ambiente efetivamente usado para build/publicação.
- Provisionamento seguro do primeiro administrador.
- O Worker publicado anteriormente ainda precisa receber o novo build e ser verificado no URL público.
- Não foi executado teste ponta a ponta real contra Supabase/Auth/RLS com contas distintas.
- Renderização do mascote WebGL ainda precisa ser verificada em dispositivos físicos e navegadores sem suporte; o fallback WebP foi mantido.

## Funcionalidades ainda pendentes

1. Convites seguros e provisionamento de contas de alunos.
2. Matrículas e gestão de vínculo aluno/turma.
3. Biblioteca: cursos, módulos, unidades, versões e materiais.
4. Recorrência, edição/cancelamento de aulas e liberação de unidades.
5. Portal funcional do aluno: aulas, conteúdo liberado, preparações e progresso.
6. Atividades, submissões, tentativas, correção e feedback.
7. Financeiro: planos, cobranças e registro de pagamentos.
8. Notificações internas e preferências.
9. Testes automatizados de interface, integração e autorização positiva/negativa.
10. Teste de acessibilidade, responsividade, desempenho do 3D e PWA.
11. Deploy final e validação em mobile e desktop.

## Segurança e custo

- Não habilitar cadastro público.
- Nunca colocar service_role/secret key no navegador ou no Git.
- Não inserir dados reais de alunos até testar RLS com contas distintas.
- Manter custo recorrente adicional em R$0; não ativar planos, add-ons ou serviços pagos sem aprovação explícita.
- O sucesso do build não é prova de que o produto completo está pronto.

## Critério de conclusão

O Buddy Class só poderá ser declarado pronto quando os fluxos de professor e aluno estiverem completos, os dados persistirem no Supabase, as permissões RLS passarem por testes positivos e negativos, as migrations estiverem aplicadas, o build e testes estiverem verdes e a versão atualizada estiver publicada e verificada.

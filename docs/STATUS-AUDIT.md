# Auditoria técnica — Buddy Class

Atualização: 2026-12-12

## Estado confirmado no repositório

- React 19 + Vite + TypeScript; Supabase JS client configurado por variáveis de ambiente.
- Login por e-mail/senha com Supabase Auth, restauração de sessão e logout.
- Leitura do perfil autenticado e separação inicial por papel admin/aluno.
- Administrador: listagem de alunos, criação/listagem de turmas e criação/listagem de encontros.
- Três migrations SQL versionadas com políticas RLS e funções controladas para submissão de respostas e conclusão de preparações.
- Interface responsiva, com navegação mobile e componentes iniciais de formulário/listagem.
- GitHub Actions valida TypeScript e build. Isso não valida SQL, RLS, conectividade com Supabase nem fluxos reais.

## Dependências externas ainda não concluídas

- As migrations ainda não foram aplicadas no projeto Supabase remoto.
- As variáveis VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY não foram verificadas no ambiente de build/publicação.
- Não foi possível executar testes reais de autenticação, banco ou RLS; não há conexão administrativa Supabase disponível nesta sessão.
- O Worker publicado anteriormente não foi redeployado/verificado após as alterações recentes.
- O primeiro administrador ainda precisa ser provisionado por operação confiável no banco.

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
10. Verificação de acessibilidade, segurança e publicação final.

## Segurança e custo

- Não habilitar cadastro público.
- Nunca colocar service_role/secret key no navegador ou no Git.
- Não inserir dados reais de alunos até aplicar e testar RLS com contas distintas.
- Manter custo recorrente adicional em R$0; não ativar planos, add-ons ou serviços pagos sem aprovação explícita.
- O sucesso do build não deve ser descrito como conclusão do produto.

## Critério de conclusão

O Buddy Class só poderá ser declarado pronto quando os fluxos de professor e aluno estiverem completos, dados persistirem no Supabase, as permissões RLS passarem por testes positivos e negativos, as migrations estiverem aplicadas e a versão final estiver publicada e verificada.

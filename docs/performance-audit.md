# Auditoria técnica e desempenho

## 1. Causa da quebra visual

O histórico do Git mostrou que `src/styles/components.css` foi substituído acidentalmente por um arquivo que começava com o texto literal `undefined`, removendo mais de duas mil linhas de regras compartilhadas. A folha de estilos foi restaurada a partir do último commit íntegro anterior à sobrescrita e os estilos posteriores válidos foram preservados.

O build agora executa `scripts/validate-styles.mjs`, que bloqueia CSS ausente, texto literal `undefined`, seletores estruturais essenciais ausentes e chaves desbalanceadas.

## 2. Estrutura do produto

A revisão preserva a arquitetura mobile-first:
- `App` resolve sessão e perfil.
- `AdminAppShell` e `StudentAppShell` mantêm navegação separada e compartilham componentes visuais.
- Componentes reutilizáveis ficam em `src/components`.
- Telas específicas de perfil ficam em `src/platform/mobile/screens`.
- Regras e consultas de dados compartilhadas ficam em `src/lib`.
- Supabase RLS continua sendo a fronteira de autorização; filtros do cliente reduzem payload, mas não substituem RLS.

O modelo pedagógico permanece: curso (Book 1, Book 2 etc.) → módulos → atividades; turmas vinculam módulos e matrículas; professor libera lotes de até quatro atividades; o aluno só recebe o conteúdo liberado para suas matrículas ativas.

## 3. Consultas otimizadas nesta revisão

- O sino de notificações recebe o ID da sessão já resolvida em `App`, removendo uma chamada redundante `auth.getUser()` em cada shell.
- A área do aluno filtra os itens de lotes por estado liberado, turma matriculada e atividade ativa diretamente no Supabase. A consulta também carrega a atividade relacionada, eliminando uma leitura ampla de todas as atividades e filtros quadráticos com `some()` no navegador.
- O calendário do aluno reutiliza `useMonthlyClassSessions`, compartilhando a lógica de janela mensal, ordenação e cache com o administrador; o hook aceita escopo opcional de turmas.
- Dashboard e tela Alunos compartilham `useClassOptions`, evitando duplicar a mesma leitura de turmas.
- Detalhe da turma recupera nomes dos alunos pelo relacionamento da matrícula em uma consulta, e só busca candidatos quando o modal de adicionar alunos é aberto.

## 4. Código morto e redundância removidos

- Removidos `DashboardSkeleton` e `FormSkeleton`, sem consumidores nas telas; mantido `ListSkeleton`, que continua em uso.
- Removidas regras CSS exclusivas dos skeletons não utilizados.
- Consolidada a escala tipográfica dos indicadores em um bloco responsivo único.
- Fontes foram movidas de `@import` dentro de CSS para `link` no HTML, com `preconnect` para iniciar a conexão antes da folha de estilos.

## 5. Índices de consulta

A migration `202612130028_query_performance_indexes.sql` acrescenta índices para:
- Cobranças filtradas por aluno e vencimento.
- Cobranças ordenadas por vencimento no painel.
- Planos de cobrança ativos por aluno e próximo vencimento.
- Respostas filtradas por atividade e matrícula.
- Devolutivas publicadas por resposta e data.

Os índices existentes de matrículas, sessões e resposta de avaliação foram preservados; não foram duplicados.

## 6. Limites desta revisão

A revisão é estática e baseada no código versionado, esquema de migrations e CI. Não substitui testes de carga com volume real de produção nem teste manual em cada tamanho de tela. As páginas de grandes listas continuam sem paginação completa; a arquitetura já limita a fila de correção a 150 respostas e as notificações a 20. Essas telas devem receber paginação quando os volumes reais crescerem.

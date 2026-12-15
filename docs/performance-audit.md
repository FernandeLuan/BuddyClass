# Auditoria técnica e desempenho — Buddy Class

Atualização: 15/12/2026

## Arquitetura confirmada

O modelo pedagógico é Curso → Módulos → Atividades. Turmas vinculam módulos; alunos são matriculados em turmas e recebem somente lotes liberados para matrículas ativas. Não há duplicação de cadastro nem vínculo aluno-curso paralelo.

A aplicação é mobile-first. Shells de administrador e aluno permanecem separados; domínio e acesso a dados ficam em `src/features/*`. A autorização é garantida pelo Supabase RLS e pelos RPCs, não por filtros visuais.

## Fronteira de dados

As telas de negócio não importam o cliente Supabase diretamente. Consultas e mutações estão organizadas em:
- `features/activities`: atividades, itens, gabaritos, fila e correções.
- `features/classes`: turmas, matrículas, módulos vinculados e agenda.
- `features/dashboard`: métricas do painel.
- `features/finance`: cobranças, recorrências, pagamentos e dados financeiros do aluno.
- `features/students`: diretório, convites, status, aprendizagem e calendário do aluno.
- `features/shared`: normalização de relacionamentos e regras puras.

Acesso direto ao Supabase permanece somente nas telas de autenticação e no `App.tsx`, responsável pelo ciclo global de sessão. `scripts/validate-architecture.mjs` verifica essa fronteira no build.

## Consultas e índices

A migration `202612150001_remove_legacy_rpc_and_index_foreign_keys.sql` adiciona índices para:
- chaves estrangeiras sem índice: lote por módulo, log por autor, cobrança por recorrência, vínculo de módulo por módulo, sessão por regra de recorrência, avaliação por criador, solicitação de suporte por matrícula e pagamento por confirmador;
- financeiro: cobrança por aluno/vencimento, lista administrativa por vencimento e plano ativo por aluno/próximo vencimento;
- aprendizagem: respostas por matrícula/atividade/data e avaliações publicadas por resposta/data.

O índice composto de cobranças começa por `student_id` e cobre a FK. Em `billing_schedules`, o índice parcial de planos ativos não cobre todas as linhas para verificações de FK; por isso permanece também um índice completo em `student_id`. A FK `payment_settings.updated_by` não recebe índice: a tabela é uma configuração singleton e o índice não teria seletividade útil.

A fila de correção mantém limite explícito de 150 respostas e a central de notificações de 20 itens. O financeiro ainda carrega o histórico por aluno e precisa de paginação por cursor quando o volume real justificar; não se deve reduzir limites e esconder histórico.

## Código morto e segurança

- O RPC legado `create_activity_with_items` foi removido porque ainda referenciava `unit_versions`, tabela já removida, e não tinha consumidor no frontend. O fluxo ativo usa `create_module_activity_with_questions`.
- Migrations históricas permanecem versionadas para preservar o histórico do banco.
- Os 18 índices sem uso observado pelo Advisor (incluindo os recém-criados, ainda sem tráfego suficiente) não foram removidos: o ambiente ainda tem pouco tráfego e estatísticas de uso não são representativas.
- As policies RLS permissivas sobrepostas não foram consolidadas automaticamente, pois podem representar caminhos distintos de leitura de aluno e administração.
- Os RPCs SECURITY DEFINER acessíveis a authenticated foram inspecionados: operações de professor verificam `is_admin()`; envio de resposta valida `auth.uid()`, matrícula, liberação e tentativas. Nenhum desses RPCs é executável por `anon`.
- A proteção contra senhas vazadas permanece uma configuração de Auth a ser habilitada no painel Supabase.

## Limites da análise

O build valida TypeScript estrito, integridade CSS e fronteira de dados. A suíte Supabase local executa migrations e pgTAP; Playwright valida navegação mobile em Chromium e WebKit. Não foram medidos ganhos de latência nem executado EXPLAIN ANALYZE com volume representativo. A auditoria de CSS não remove seletores automaticamente, pois classes dinâmicas e estados condicionais podem gerar falsos positivos.


## Advisor pós-deploy — 15/12/2026

Após a migration, o Advisor identifica 14 funções SECURITY DEFINER executáveis por authenticated (nenhuma por anon), 16 sobreposições de policies permissivas, uma FK sem índice em `payment_settings.updated_by` e 18 índices sem uso observado. A FK singleton permanece sem índice por baixa seletividade. Os índices novos ainda não aparecem como usados porque o ambiente tem pouco tráfego; manter até haver métricas representativas. A proteção contra senhas vazadas deve ser habilitada manualmente em Supabase Auth.

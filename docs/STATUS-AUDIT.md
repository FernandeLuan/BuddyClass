# Auditoria técnica — Buddy Class

Data da auditoria: 2026-12-12

## Resumo executivo

O repositório contém uma casca visual inicial em React + Vite + TypeScript. Ainda não contém o MVP funcional definido no planejamento do produto. A publicação no Cloudflare comprova apenas que os arquivos estáticos foram compilados e servidos; não comprova autenticação, persistência, regras de negócio ou segurança.

## O que existe

- Aplicação React inicial (`src/App.tsx`).
- Folha de estilos única (`src/styles.css`).
- Navegação local entre cinco seções, controlada por estado React.
- Telas de placeholder para Início, Agenda, Alunos, Atividades e Mais.
- Dependência do SDK Supabase no `package.json`, mas sem integração identificada nos arquivos inspecionados.
- Scripts Vite para desenvolvimento, build, preview e typecheck.

## Lacunas confirmadas nos arquivos inspecionados

- Nenhum fluxo de login, convite, recuperação de senha ou sessão.
- Nenhuma consulta ou gravação no Supabase.
- Nenhuma migração SQL ou política RLS identificada.
- Agenda, alunos e atividades exibem estados vazios; ações estão desabilitadas.
- A área Mais contém cartões sem navegação ou funcionalidade.
- Nenhum teste automatizado está configurado no `package.json`.
- A interface usa um único componente de aplicação e uma folha CSS extensa, sem separação por domínio ou layouts distintos para professor e aluno.
- Os indicadores da página inicial são placeholders, não métricas reais.

## Riscos

1. Não cadastrar dados reais de alunos até existir autenticação e RLS testadas.
2. Não tratar a URL pública do Worker como ambiente seguro para dados privados.
3. Não adicionar credenciais secretas ao frontend ou ao repositório.
4. Não habilitar serviços ou planos pagos; o requisito de custo recorrente adicional zero permanece obrigatório.

## Plano de recuperação

### Etapa 1 — Base de produto e qualidade
- Definir estrutura por domínio e componentes reutilizáveis.
- Separar layout administrativo e experiência do aluno.
- Estabelecer tokens visuais, acessibilidade e comportamento responsivo.
- Configurar testes de unidade e fluxo com Playwright.

### Etapa 2 — Backend seguro
- Criar migrações PostgreSQL revisáveis.
- Implementar Auth, perfis, convites e papéis.
- Aplicar RLS e testes negativos de acesso.
- Manter o projeto Supabase no plano gratuito, sem ativar recursos pagos.

### Etapa 3 — Fluxos funcionais em ordem de dependência
1. Login, convite e perfis.
2. Alunos, turmas e matrículas.
3. Biblioteca pedagógica e versões.
4. Agenda, recorrência e liberação de unidades.
5. Preparações, atividades, respostas e feedback.
6. Financeiro manual.
7. Notificações e saúde do sistema.

## Critério de conclusão

Uma seção só será considerada pronta quando possuir interface final, persistência real, validação de regras, permissões RLS correspondentes e testes do fluxo. Uma tela estática ou um deploy bem-sucedido não contam como funcionalidade concluída.

## Limite desta auditoria

A análise foi feita sobre os arquivos README.md, package.json, index.html, src/main.tsx, src/App.tsx, src/styles.css e vite.config.ts. Não representa auditoria completa de todos os arquivos ou de um projeto Supabase, pois não há conexão de banco configurada nesta etapa.
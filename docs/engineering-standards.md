# Padrões de engenharia — Buddy Class

## Direção das dependências

- `src/app` mantém tipos e metadados de navegação, sem dependências de telas.
- `src/features` contém regras de domínio, tipos e acesso ao Supabase. Não importa telas, shells ou componentes visuais.
- `src/components` contém componentes neutros e reutilizáveis. Não importa telas de uma plataforma ou de um perfil.
- `src/platform/mobile` contém composição de interface mobile e pode consumir `features` e `components`.
- `src/lib` contém infraestrutura, cache e utilitários transversais.
- `src/App.tsx` é a composição dos perfis, sessão e navegação. Telas são carregadas com `React.lazy`.

## Fronteiras de perfil

- Admin/professor e aluno têm shells, navegações, rotas e telas independentes.
- Uma tela de um perfil não importa componentes de tela do outro perfil.
- O que for genuinamente neutro pode permanecer em `src/components` ou `src/features/shared`.
- Autorização nunca depende de ocultar um botão ou filtrar a interface. RLS e RPCs validam o usuário e o papel.

## Dados e consultas

- Consultas e mutações de negócio ficam em `src/features/<domínio>`.
- Chaves de cache incluem perfil/escopo quando necessário e são invalidadas após mutações que alteram seus dados.
- Consultas independentes usam `Promise.all`; dependências sequenciais precisam ser justificadas.
- Telas não carregam detalhes de outra aba antes de essa aba ser aberta.
- Contadores e resumos são calculados no banco quando não exigem dados detalhados no navegador.
- Nunca reduzir limites para esconder histórico: usar paginação quando os conjuntos crescerem.
- RPCs com dados privados verificam o perfil e são concedidas somente aos papéis necessários.

## Carregamento e feedback

- Bootstrap de autenticação/perfil usa `AppBootstrap`, sem reaproveitar o formulário de login.
- Conteúdo de tela usa skeleton parcial com dimensões próximas ao conteúdo final.
- Ações usam loading no controle acionado; atualizar um cartão não deve bloquear toda a tela.
- Dados em cache permanecem visíveis durante atualização em segundo plano.
- Todo estado de carregamento tem estado de erro e de vazio correspondente.

## Componentização

Extrair componentes quando houver uma responsabilidade e um estado visual/de interação próprios, por exemplo:
- formulário/modal de edição;
- fila/lista com filtros;
- editor de resposta/correção;
- seção independente com consulta ou estado específico.

Não fragmentar markup trivial nem criar abstrações com apenas um uso e sem comportamento próprio.

## CSS e mobile

- Estilos da aplicação mobile ficam em `src/platform/mobile/styles`; tokens/base globais ficam em `src/styles`.
- Seletor específico de tela deve ter escopo de página ou componente.
- Não remover regras repetidas sem verificar a ordem da cascata, breakpoints, estados e regressões visuais.
- O produto desta fase é mobile-only. Não criar telas desktop nem usar breakpoints para transformar o shell mobile em desktop.

## Verificações obrigatórias

Antes de abrir PR:
1. `npm test`
2. `npm run check`
3. `npm run build`
4. Smoke mobile Chromium/WebKit.
5. Integração Supabase local/efêmera e pgTAP de RLS.
6. Revisar diff para alterações não relacionadas e confirmar que dados de produção não foram usados como fixture.

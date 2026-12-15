# Publicação manual do Buddy Class

Este roteiro prepara a publicação da PR #41 sem depender do GitHub Actions. Não publica automaticamente e não altera o banco ou o Worker até que cada etapa seja executada manualmente.

## Estado conhecido em 15/12/2026

- Projeto Supabase: `nbtyuqpuwxlqzjmemgcf` — status `ACTIVE_HEALTHY`.
- Última migration registrada em produção: `20261215164500_class_weekly_schedule_management`.
- Migration pendente incluída na PR #41: `20261215180000_editable_finance_and_recurrences.sql`.
- Worker Cloudflare: `buddyclass`.
- Branch da PR: `fix/crud-parity-students-classes`.

Os workflows GitHub de deploy e migrations aceitam somente execução manual (`workflow_dispatch`). O CI de validação continua separado e não foi marcado como aprovado: os últimos jobs terminaram sem runner e sem etapas/logs.

## 1. Pausar a publicação automática do Cloudflare

Antes do merge, abra Cloudflare Dashboard → **Workers & Pages → buddyclass → Settings → Builds → Disconnect**. Isso desconecta o gatilho de build/deploy do GitHub para este Worker; não apaga o Worker nem os domínios. Depois disso, a publicação será feita diretamente pelo Wrangler. A documentação oficial descreve esse caminho em [Disconnecting builds](https://developers.cloudflare.com/workers/ci-cd/builds/).

Se a integração permanecer conectada, um push/merge na branch configurada pode disparar build e deploy automáticos. Portanto, não faça o merge antes de desconectar essa integração caso queira manter a publicação exclusivamente manual.

## 2. Preparar e validar a branch da PR

Em um computador, clone o repositório privado e entre na branch da PR, sem mesclar ainda:

```bash
git clone https://github.com/FernandeLuan/BuddyClass.git
cd BuddyClass
git fetch origin fix/crud-parity-students-classes
git checkout fix/crud-parity-students-classes
```

Requisitos fixados pelo repositório:
- Node.js: versão definida em `.node-version` (22.23.5).
- npm: 10.9.9.

Instale as dependências:

```bash
npm ci
```

## 3. Configurar as variáveis públicas do frontend

Copie `.env.example` para `.env.local` e configure:

```dotenv
VITE_SUPABASE_URL=https://nbtyuqpuwxlqzjmemgcf.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sua_chave_publicavel_sb_publishable
VITE_SENTRY_DSN=
```

Obtenha a chave publicável no painel do projeto Supabase. Essa chave é destinada ao frontend e depende de RLS para proteger os dados.

**Nunca** coloque no `.env.local` do frontend, no Git ou no navegador:
- `service_role` ou secret key do Supabase;
- senha do banco;
- `SUPABASE_ACCESS_TOKEN`;
- token de API do Cloudflare.

O arquivo `.env.local` é ignorado pelo Git.

## 4. Validar o código e o pacote de publicação

Com as variáveis configuradas, execute:

```bash
npm test
npm run build
npm run deploy:dry-run
```

O build executa a auditoria arquitetural, valida os estilos, roda TypeScript e gera os arquivos de produção em `dist/`. O dry-run reconstrói o projeto e valida o pacote Wrangler sem publicar.

Não prossiga se algum comando falhar; registre a mensagem completa. Não considere os testes aprovados antes de ver os comandos terminarem com sucesso.

## 5. Mesclar a PR validada

Depois dos comandos locais concluírem sem erros, abra [PR #41](https://github.com/FernandeLuan/BuddyClass/pull/41) e faça o merge para `main`.

Os checks do GitHub continuam vermelhos porque os jobs recentes não receberam runner. Se uma regra de proteção impedir o merge por causa desses checks, não marque os checks manualmente como aprovados. Pare e compartilhe a mensagem de bloqueio para avaliarmos a regra apropriada.

Depois do merge, atualize a cópia local:

```bash
git checkout main
git pull
```

## 6. Aplicar a migration no Supabase

Faça login no CLI:

```bash
npx supabase@3.6.0 login
```

Pré-visualize o que será aplicado:

```bash
npx supabase@3.6.0 db push --remote=nbtyuqpuwxlqzjmemgcf --dry-run
```

Confira a saída antes de prosseguir. Para esta entrega, o esperado é somente a migration:

`20261215180000_editable_finance_and_recurrences.sql`

Se aparecer qualquer outra migration, alteração inesperada ou erro de conexão, pare e não aplique.

Quando o dry-run estiver correto, aplique:

```bash
npx supabase@3.6.0 db push --remote=nbtyuqpuwxlqzjmemgcf
```

O CLI pode solicitar a senha do banco e confirmação da alteração. Confirme somente depois de revisar a lista apresentada. O comando registra a migration no histórico remoto.

Depois, confira no Supabase Dashboard que `20261215180000` aparece como aplicada. Não edite migrations que já foram aplicadas.

## 7. Publicar no Cloudflare

Autentique o Wrangler na conta Cloudflare que contém o Worker `buddyclass`:

```bash
npx wrangler login
```

Publique:

```bash
npm run deploy
```

O script `deploy` executa novamente `npm run build` antes de chamar `wrangler deploy`, evitando publicar uma pasta `dist/` antiga. A publicação direta pelo Wrangler não depende de um runner do GitHub Actions.

Se houver erro, copie a saída integral do terminal; não tente contornar erros de autenticação, conta ou configuração.

## 8. Verificação pós-publicação

No Cloudflare Dashboard, abra **Workers & Pages → buddyclass → Deployments** e confira que a versão mais recente está ativa. Use o domínio exibido em **Settings → Domains & Routes** para abrir a aplicação.

Faça o smoke test sem alterar dados reais desnecessariamente:
1. Entrar com a conta administrativa.
2. Abrir Alunos, Turmas, Atividades e Financeiro.
3. Abrir os formulários de edição de aluno, cobrança pendente, recorrência e encontro.
4. Entrar com uma conta de aluno e confirmar que a área de atividades continua acessível e respeita as liberações da turma.

Para testar gravações, use registros de QA controlados; não altere pagamentos ou dados reais de alunos apenas para testar a interface.

## Rollback e segurança

- Se a versão do Worker apresentar falha, use **Deployments** no Cloudflare para reativar uma versão anterior conhecida como boa.
- A migration de banco é uma alteração versionada e não deve ser desfeita apagando linhas do histórico. Uma reversão SQL exige uma migration corretiva revisada.
- Não habilite planos pagos, não aumente orçamento e não publique uma chave administrativa no frontend para contornar os bloqueios de CI.
- A publicação manual só deve ser considerada concluída depois que o Wrangler retornar sucesso e a versão ativa for conferida no Dashboard.

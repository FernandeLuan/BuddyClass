# Publicação do Buddy Class

Este procedimento descreve a sequência usada no repositório atual. A branch `main` é a única origem de produção; PR aberto e preview não alteram a aplicação ativa.

## Pipeline de frontend

1. Abrir PR para `main`.
2. Aguardar `Validate Buddy Class`, `Buddy Class database integration` e `Buddy Class mobile E2E` concluírem com sucesso no mesmo commit.
3. Fazer merge. O workflow `Deploy BuddyClass to Cloudflare Workers` verifica os três resultados do SHA exato, compila e publica no Worker `buddyclass`.
4. Confirmar o sucesso do deploy e a resposta HTTP 200 do domínio de produção.

Não considere o merge como publicação. A versão só está disponível depois de o workflow de Cloudflare terminar com sucesso.

## Supabase: migrations

O workflow `Apply Supabase migrations` é manual (`workflow_dispatch`). Ele faz `supabase db push --dry-run`, depois aplica migrations pendentes e publica a Edge Function de convite e o feed de calendário.

Secrets necessários em GitHub Actions:
- `SUPABASE_ACCESS_TOKEN`
- `SUPABASE_DB_PASSWORD`
- `SUPABASE_PROJECT_ID` (referência `nbtyuqpuwxlqzjmemgcf`)

Antes de confirmar a execução, confira a lista exata de migrations pendentes. Não edite nem renomeie uma migration que já tenha sido aplicada. O nome/versão do arquivo precisa corresponder ao histórico remoto de `supabase_migrations.schema_migrations`.

### Histórico de produção em 17/12/2026

As migrations desta entrega foram aplicadas e confirmadas em produção:

- `20261217114953_monthly_charges_and_notifications`
- `20261217115012_calendar_feed_tokens`
- `20261217123246_remove_charge_rejection_rpc`

Os arquivos versionados no repositório devem manter exatamente esses identificadores.

## Edge Function de calendário

A função `calendar-feed` está ativa com `verify_jwt=false` porque autentica cada requisição por token aleatório de 256 bits. O banco armazena somente SHA-256 do token. O token é privado, apresentado uma única vez no painel Configurações e revogável pelo usuário.

Alunos recebem somente encontros das matrículas ativas; a situação da conta é revalidada em cada requisição. Administradores recebem os encontros de todas as turmas.

## Notificações push externas

As notificações dentro do aplicativo não dependem de Web Push. Para alertas quando o aplicativo estiver fechado, configure as variáveis descritas em [push-notifications-setup.md](./push-notifications-setup.md) e o Database Webhook. Nunca adicione chaves privadas ou segredos ao código.

## Verificações pós-release

- Confirmar o workflow de Cloudflare como `success`.
- Abrir o domínio de produção e entrar como administrador e aluno.
- Conferir Alunos, Financeiro, Configurações e Atividades.
- Em Configurações → Agenda externa, gerar um link de teste e revogá-lo depois.
- Testar inscrições com uma conta QA; não alterar pagamentos ou atividades de alunos reais apenas para validar a interface.

## Rollback

Se a interface apresentar regressão, reverta o Worker para a implantação anterior estável pelo Cloudflare. Não apague linhas de histórico de migrations e não tente desfazer migrations já aplicadas por edição manual; correções de banco devem ser feitas por uma nova migration revisada.

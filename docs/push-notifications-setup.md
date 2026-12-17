# Configurar notificações push do Buddy Class

As notificações dentro do aplicativo funcionam sem Web Push. Para receber alertas com o aplicativo fechado, configure uma única chave VAPID e mantenha o mesmo par durante toda a vida das assinaturas.

## 1. Gerar o par VAPID uma única vez

Em um terminal confiável, execute:

```bash
npm install --global web-push
web-push generate-vapid-keys --json
```

Guarde o resultado em um cofre de segredos. Não gere outro par depois de os alunos cadastrarem dispositivos: trocar as chaves invalida as assinaturas criadas com a chave pública anterior.

## 2. GitHub Actions

No repositório `FernandeLuan/BuddyClass`, abra Settings → Secrets and variables → Actions e cadastre:

- `VITE_WEB_PUSH_PUBLIC_KEY`: somente a chave pública do par.

O workflow de produção informa no log se essa variável está presente. A chave é embutida no build do cliente, então não coloque a chave privada nesse segredo.

## 3. Supabase Edge Function

No terminal, com a Supabase CLI autenticada e o projeto Buddy Class vinculado, configure:

```bash
supabase secrets set \
  VAPID_PUBLIC_KEY="CHAVE_PUBLICA" \
  VAPID_PRIVATE_KEY="CHAVE_PRIVADA" \
  VAPID_SUBJECT="mailto:EMAIL_REAL_DE_CONTATO" \
  PUSH_WEBHOOK_SECRET="SEGREDO_ALEATORIO_COM_PELO_MENOS_32_CARACTERES" \
  --project-ref nbtyuqpuwxlqzjmemgcf
```

Use o mesmo par público/privado gerado no passo 1. O subject deve ser um endereço real de contato ou uma URL válida; não use um endereço de exemplo.

## 4. Webhook de notificações

No Supabase Dashboard, configure um Database Webhook para `public.notifications`, evento INSERT, apontando para:

`https://nbtyuqpuwxlqzjmemgcf.supabase.co/functions/v1/send-web-push`

Adicione o header `x-webhook-secret` com o mesmo valor definido em `PUSH_WEBHOOK_SECRET`. Não coloque esse segredo no código do aplicativo nem em um arquivo versionado.

## 5. Teste

1. Faça um novo deploy do Cloudflare Workers depois de definir `VITE_WEB_PUSH_PUBLIC_KEY`.
2. Cadastre o aparelho em Configurações → Notificações no dispositivo.
3. Crie uma cobrança ou outro aviso para uma conta que tenha uma assinatura push ativa.
4. Confira a entrega no aparelho e os logs da Edge Function `send-web-push`.

No iPhone/iPad, o Buddy Class precisa estar instalado pela opção Adicionar à Tela de Início. Uma aba normal do Safari não recebe Web Push.

## Segurança

- Nunca publique a chave privada VAPID ou o segredo do webhook.
- Não gere um novo par só para corrigir um erro de configuração.
- A ausência da chave pública desativa apenas o push externo; a caixa de notificações dentro do aplicativo continua disponível.

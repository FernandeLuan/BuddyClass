# Notificações push do Buddy Class

O app já registra inscrições de dispositivos na tabela `public.push_subscriptions` e o service worker mostra notificações recebidas. O envio externo é acionado por um Database Webhook na tabela `public.notifications`.

## 1. Gerar chaves VAPID

Gere o par em uma máquina confiável. Não coloque a chave privada no GitHub nem no build do navegador:

```bash
npx web-push generate-vapid-keys
```

Guarde a chave pública e a privada. Gere também um segredo exclusivo para o webhook:

```bash
openssl rand -hex 32
```

## 2. Configurar o Supabase Edge Function

No projeto `nbtyuqpuwxlqzjmemgcf`, abra **Edge Functions → Secrets** e configure:

- `VAPID_PUBLIC_KEY`: chave pública VAPID.
- `VAPID_PRIVATE_KEY`: chave privada VAPID.
- `VAPID_SUBJECT`: contato, por exemplo `mailto:suporte@seudominio.com`.
- `PUSH_WEBHOOK_SECRET`: segredo gerado para o webhook.
- `SUPABASE_SERVICE_ROLE_KEY` ou `SUPABASE_SECRET_KEY`: chave de servidor com acesso à tabela `push_subscriptions`.

A função `send-web-push` usa `verify_jwt=false` porque valida o segredo privado do webhook no cabeçalho `x-webhook-secret`. Não exponha esse segredo no app.

## 3. Configurar o build do Cloudflare

No GitHub, abra **Settings → Secrets and variables → Actions → New repository secret** e cadastre:

- `VITE_WEB_PUSH_PUBLIC_KEY`: a mesma chave pública VAPID definida em `VAPID_PUBLIC_KEY` no Supabase.

O workflow de publicação lê esse secret e injeta a variável no build do Cloudflare. A chave pública pode ser incluída no bundle; a chave privada nunca pode.

Depois de cadastrar ou alterar o secret, faça um novo deploy da branch `main` para gerar um bundle com a chave atualizada.

## 4. Criar o Database Webhook

No Supabase, abra **Database → Webhooks** e crie um webhook:

- Tabela: `public.notifications`
- Evento: `INSERT`
- Destino: Edge Function `send-web-push`
- Método: `POST`
- Cabeçalho personalizado: `x-webhook-secret: <PUSH_WEBHOOK_SECRET>`
- Content-Type: `application/json`

O webhook deve enviar o payload padrão de Database Webhooks do Supabase. Não habilite a função para chamadas públicas sem o cabeçalho secreto.

## 5. Ativar em cada aparelho

O usuário entra no Buddy Class, abre o sino e toca em **Ativar neste aparelho**. O navegador pede permissão, cria a inscrição e ela é salva para a própria conta.

No iPhone/iPad, notificações Web Push exigem iOS/iPadOS 16.4 ou posterior e o Buddy Class aberto como app instalado pela **Tela de Início**. No Safari, use **Compartilhar → Adicionar à Tela de Início** e depois abra o Buddy Class pelo ícone instalado. Abrir apenas uma aba do Safari/Chrome não é suficiente.

## 6. Teste de aceite

1. Instale/atualize o PWA e faça login.
2. Ative notificações pelo sino e aceite o pedido do sistema.
3. Confirme que foi criada uma linha em `push_subscriptions` para o usuário atual.
4. Insira uma notificação de teste para esse usuário em `public.notifications`.
5. Confirme o recebimento com o app fechado.
6. Remova a permissão/inscrição e confirme que o dispositivo deixa de receber.

O histórico interno e o Realtime continuam funcionando mesmo que push não seja configurado. Cada dispositivo mantém sua própria inscrição.

# Sugestões de correção com IA

A Edge Function é implantada pelo workflow de migrations do Supabase quando há alteração neste diretório.

## Configuração

1. Crie uma chave no Google AI Studio.
2. Cadastre-a como secret no Supabase (não use no frontend nem no Git):

```sh
supabase secrets set GEMINI_API_KEY=SUA_CHAVE --project-ref SEU_PROJECT_ID
```

3. Opcionalmente, defina `APP_ORIGIN` como o domínio publicado do BuddyClass para restringir CORS.

A função usa o modelo `gemini-3.8-flash`. O modelo `gemini-2.5-flash` foi retirado em 20/10/2026. A chamada usa o cabeçalho `x-goog-api-key`, e erros temporários 429/5xx recebem até três tentativas com espera progressiva.

A função valida a sessão e o perfil de administrador, busca a resposta e o gabarito privado no banco e retorna apenas uma sugestão. Nunca publica a correção nem cria notificações; a confirmação é feita pelo professor. Sem a chave, a correção manual continua disponível.

Confirme a quota e as condições atuais do modelo no Google AI Studio. O projeto não deve ativar um plano pago ou ultrapassar a quota aprovada sem autorização.

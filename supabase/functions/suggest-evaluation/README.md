# Sugestões de correção com IA

A Edge Function é implantada pelo workflow **Deploy BuddyClass AI function**.

## Configurar sem adicionar uma assinatura paga ao BuddyClass

1. Crie uma chave de API no Google AI Studio.
2. Cadastre a chave como secret no Supabase (não coloque a chave no frontend nem no Git):

```sh
supabase secrets set GEMINI_API_KEY=SUA_CHAVE --project-ref SEU_PROJECT_ID
```

3. O workflow do GitHub publica a função quando este diretório é alterado.

A função valida a sessão e o perfil de administrador, busca a resposta e o gabarito privado no banco e retorna apenas uma sugestão. Usa `gemini-3.8-flash`; o modelo `gemini-2.5-flash` foi retirado em 20/10/2026. Erros transitórios 429/5xx recebem até três tentativas com espera progressiva. A chave é enviada no cabeçalho `x-goog-api-key`, não na URL. Ela não publica avaliações nem cria notificações. A publicação depende da confirmação explícita do professor.

O uso do provedor deve permanecer dentro da quota gratuita disponível; limites e condições do plano gratuito podem mudar.


Deployment is automated by the Supabase migration workflow whenever this function directory changes. The deploy command runs with explicit confirmation enabled for non-interactive CI.

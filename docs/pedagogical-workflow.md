# Fluxo pedagógico do BuddyClass

## Limites desta entrega

Esta área não cria cadastro paralelo, ficha administrativa nem histórico cadastral do aluno. Ela utiliza a identidade e as matrículas ativas já existentes. O histórico de tentativas descrito aqui é estritamente pedagógico e pertence às atividades.

## Fluxo do professor

1. Na Biblioteca, criar curso, módulo e unidade. Ao criar a unidade, o sistema cria a primeira versão.
2. Liberar a unidade para uma turma existente. O RPC valida o papel admin e associa o módulo à turma.
3. Em Atividades, escolher unidade, turma, etapa pedagógica (preparação pré-aula, durante a aula, avaliação ou revisão) e formato (banco de palavras, tradução, construção de frases, perguntas e respostas, listening, conversação ou revisão escrita).
4. Adicionar itens individuais de vocabulário, frases ou resposta livre. Cada item tem enunciado, contexto opcional e gabarito privado.
5. A tabela `activity_item_keys` tem RLS exclusiva do professor. O aluno não recebe as respostas esperadas.
6. A fila **Pendentes** mostra submissões aguardando correção; **Enviadas** preserva as devolutivas publicadas; **Preparações** separa o que a turma entregou antes do encontro, para consulta antes e durante a aula.
7. O professor pode pedir uma sugestão de IA, editar resultado e feedback, ou corrigir tudo manualmente.
8. Ao enviar feedback com `published_at`, o trigger cria uma notificação idempotente para o aluno.

## Fluxo do aluno

- O aluno vê atividades de unidades liberadas para suas matrículas ativas.
- Responde cada item separadamente e envia a preparação/atividade de uma vez.
- O envio passa pelo RPC `submit_student_response`, que valida usuário, matrícula, liberação e sequência de até três tentativas. Uma nova tentativa só é liberada depois da publicação da correção anterior pelo professor.
- O envio de uma atividade da etapa `preparation` marca a conclusão em `student_preparations` dentro de um trigger do banco.
- Enquanto aguarda a correção, o aluno vê o estado de espera e não pode enviar uma nova tentativa.
- Depois da publicação, vê o feedback do professor, o resultado e o histórico de tentativas pedagógicas.
- O sino mostra apenas notificações cujo `recipient_id` corresponde ao usuário autenticado.

## Inteligência artificial

A Edge Function `supabase/functions/suggest-evaluation` consulta a resposta, a atividade e o gabarito privado no Supabase, valida a sessão e o papel de administrador e chama o modelo `gemini-3.8-flash` pela API Gemini `generateContent`. O Gemini 2.5 Flash foi retirado em 20 de outubro de 2026; este projeto usa um modelo vigente no momento desta revisão. A função repete até três vezes falhas temporárias 429/5xx com espera progressiva e envia a chave pelo cabeçalho `x-goog-api-key`, nunca pela URL.

Ela devolve apenas uma sugestão estruturada; não insere `evaluation_attempts`, não publica feedback e não envia notificações. A decisão final continua com o professor.

Configure o segredo no projeto Supabase:

    supabase secrets set GEMINI_API_KEY=SUA_CHAVE --project-ref SEU_PROJECT_ID

A função é publicada pelo workflow GitHub Actions quando o código em `supabase/functions/**` muda. O workflow usa os secrets `SUPABASE_ACCESS_TOKEN` e `SUPABASE_PROJECT_ID`. Não coloque a chave Gemini no frontend, no arquivo `.env` do Vite ou no Git.

Sem `GEMINI_API_KEY`, a função retorna HTTP 503 com uma mensagem de configuração. A correção manual permanece disponível. Confirme a quota e as condições atuais no Google AI Studio antes do uso real.

## Segurança e integridade

- Itens de atividade podem ser lidos pelo aluno quando a unidade está liberada e a matrícula está ativa.
- Gabaritos e critérios ficam em tabela separada, com RLS restrita ao professor.
- O aluno não pode gravar diretamente em `student_responses` ou `student_preparations`. Usa RPCs que validam os vínculos.
- A avaliação assistida por IA é sugestão, não decisão final.
- Notificações são criadas no banco apenas na publicação da correção do professor, não quando a IA termina a análise.
- Notificações são filtradas pelo destinatário no cliente e por RLS no banco; Supabase Realtime publica novos avisos.

## O que ainda precisa ser validado no ambiente real

- Definir `GEMINI_API_KEY` nos secrets do Supabase; opcionalmente, definir `APP_ORIGIN` para restringir CORS ao domínio publicado.
- Confirmar o deploy da função e do frontend no Cloudflare.
- Testar com contas reais separadas de professor e aluno.
- Verificar bloqueio do gabarito para aluno, limite de tentativas, marcação da preparação, publicação do feedback e notificação.
- Verificar Realtime e experiência em Safari/iPhone.

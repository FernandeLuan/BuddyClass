# Fluxo pedagógico do BuddyClass

## Limites desta entrega

Esta área não cria cadastro paralelo, ficha administrativa nem histórico cadastral do aluno. Ela utiliza a identidade e as matrículas ativas já existentes. O histórico de tentativas descrito aqui é estritamente pedagógico e pertence às atividades.

## Fluxo do professor

1. Na Biblioteca, criar curso, módulo e unidade. Ao criar a unidade, o sistema cria a primeira versão.
2. Liberar a unidade para uma turma existente. O RPC valida o papel admin e associa o módulo à turma.
3. Em Atividades, escolher unidade, turma e categoria: preparação pré-aula, prática ou avaliação.
4. Adicionar itens individuais de vocabulário, frases ou resposta livre. Cada item tem enunciado, contexto opcional e gabarito privado.
5. A tabela activity_item_keys tem RLS exclusiva do professor. O aluno não recebe as respostas esperadas.
6. A fila de correção mostra cada submissão individual, incluindo as respostas de cada item.
7. O professor pode pedir uma sugestão de IA, editar resultado e feedback, ou corrigir tudo manualmente.
8. Ao enviar feedback com published_at, o trigger cria uma notificação idempotente para o aluno.

Na fila do professor, as abas **Pendentes**, **Enviadas** e **Preparações** permitem distinguir respostas aguardando correção, devolutivas publicadas e preparações submetidas para consulta antes/durante o encontro.\n\n## Fluxo do aluno

- O aluno vê atividades de unidades liberadas para suas matrículas ativas.
- Responde cada item separadamente e envia a preparação/atividade de uma vez.
- O envio passa pelo RPC submit_student_response, que valida usuário, matrícula, liberação e sequência de até três tentativas.
- O envio de uma atividade do tipo preparation marca a conclusão em student_preparations dentro de um trigger do banco.
- Enquanto aguarda a correção, o aluno vê o estado de espera e não pode enviar uma nova tentativa.
- Depois da publicação, vê o feedback do professor, o resultado e o histórico de tentativas pedagógicas.
- O sino mostra apenas notificações cujo recipient_id corresponde ao usuário autenticado.

## Inteligência artificial

A Edge Function supabase/functions/suggest-evaluation consulta a resposta, a atividade e o gabarito privado no Supabase, valida a sessão e o papel admin e chama Gemini 3.8 Flash. Ela devolve uma sugestão estruturada; não insere evaluation_attempts, não publica feedback e não envia notificações.

Configure o segredo no projeto Supabase:

    supabase secrets set GEMINI_API_KEY=SUA_CHAVE --project-ref SEU_PROJECT_ID

A função é publicada pelo workflow GitHub Actions quando o código em supabase/functions/** muda. O workflow usa os secrets SUPABASE_ACCESS_TOKEN e SUPABASE_PROJECT_ID. Não coloque a chave Gemini no frontend, no arquivo .env do Vite ou no Git.

Sem GEMINI_API_KEY, a função retorna HTTP 503 com uma mensagem de configuração. A correção manual permanece disponível. A disponibilidade e os limites de quota do provedor podem mudar; confirme as condições atuais no Google AI Studio antes de uso real.

## Segurança e integridade

- Itens de atividade podem ser lidos pelo aluno quando a unidade está liberada e a matrícula está ativa.
- Gabaritos e critérios ficam em tabela separada, com RLS restrita ao professor.
- O aluno não pode gravar diretamente em student_responses ou student_preparations. Usa RPCs que validam os vínculos.
- A avaliação assistida por IA é sugestão, não decisão final.
- Notificações são criadas no banco apenas na publicação da correção do professor, não quando a IA termina a análise.
- Notificações são filtradas pelo destinatário no cliente e por RLS no banco; Supabase Realtime publica novos avisos.

## O que ainda precisa ser validado no ambiente real

- Definir GEMINI_API_KEY nos secrets do Supabase.
- Confirmar o deploy da função e do frontend no Cloudflare.
- Testar com contas reais separadas de professor e aluno.
- Verificar bloqueio do gabarito para aluno, limite de tentativas, marcação da preparação, publicação do feedback e notificação.
- Verificar Realtime e experiência em Safari/iPhone.

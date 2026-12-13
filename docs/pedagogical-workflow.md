# Fluxo de atividades do Buddy Class

## Princípio do produto

O Buddy Class trabalha com **atividades cadastradas previamente pelo professor e liberadas aos alunos**. Não existe uma etapa separada de preparação pré-aula, banco de palavras ou atividade de tradução como fluxo do produto.

## Fluxo do professor

1. Organizar o conteúdo na Biblioteca, usando cursos e módulos.
2. Em **Atividades**, cadastrar o título, as orientações e as perguntas. O professor pode adicionar respostas de referência privadas para apoiar a correção.
3. Associar o módulo às turmas que devem receber o conteúdo.
4. Selecionar até quatro atividades por lote. O lote começa como rascunho e só fica disponível aos alunos depois da ação **Liberar lote**.
5. Acompanhar as respostas na fila de atividades: pendentes, enviadas/corrigidas e histórico.
6. Corrigir manualmente ou solicitar uma sugestão da IA. A sugestão precisa ser revisada pelo professor; somente a publicação do feedback envia a devolutiva ao aluno.

## Fluxo do aluno

- O aluno entra com sua própria conta e precisa ter uma matrícula ativa em uma turma.
- A área do aluno apresenta somente atividades ativas que foram liberadas para uma turma em que ele está matriculado.
- Se ainda não estiver vinculado a uma turma, a conta permanece acessível, mas o conteúdo de atividades não é exibido. O professor precisa realizar o vínculo.
- O aluno responde às perguntas de cada atividade e envia as respostas.
- São permitidas até três tentativas por atividade. Uma nova tentativa depende da publicação da correção da tentativa anterior pelo professor.
- Enquanto aguarda a correção, o aluno vê que a resposta foi recebida. Depois da publicação, vê o feedback, o resultado e o histórico de tentativas.
- O sino exibe notificações destinadas ao usuário autenticado.

## Segurança e integridade

- A liberação da atividade e a matrícula ativa são verificadas antes que o conteúdo apareça ao aluno.
- As respostas de referência ficam em tabela separada, protegida por RLS para que o aluno não tenha acesso ao gabarito.
- O aluno envia respostas pelo RPC `submit_student_response`, que valida usuário, matrícula, liberação e sequência de tentativas.
- Notificações são criadas quando o professor publica o feedback, não quando a IA gera uma sugestão.

## Inteligência artificial

A Edge Function `supabase/functions/suggest-evaluation` consulta a resposta, a atividade e o gabarito privado no Supabase, valida a sessão e o papel de administrador e chama o modelo Gemini. Ela devolve apenas uma sugestão estruturada: não insere uma correção, não publica feedback e não envia notificações.

A decisão final continua com o professor. Sem `GEMINI_API_KEY`, a correção manual permanece disponível.

## Validação necessária

- Testar o vínculo de uma conta de aluno a uma turma ativa.
- Confirmar que rascunhos não aparecem ao aluno e que lotes liberados aparecem somente para alunos matriculados na turma correspondente.
- Testar envio de respostas, limite de tentativas e bloqueio de nova tentativa enquanto a correção anterior não foi publicada.
- Confirmar que o gabarito permanece restrito ao professor.
- Testar publicação do feedback, notificação e experiência em Safari/iPhone.

# Homologação do Buddy Class

## Escopo

A homologação roda contra o Worker de produção, conforme decisão do proprietário do projeto. Os testes E2E são somente de leitura: não enviam respostas, não confirmam/cancelam cobranças e não excluem registros de negócio.

A rotina de massa de dados cria registros identificados por `[QA]` e duas contas fixas no domínio reservado `buddyclass.test`:

- `qa-admin@buddyclass.test`
- `qa-student@buddyclass.test`

A massa contém uma turma ativa, um curso, um módulo, uma atividade liberada com gabarito privado, um encontro futuro e uma cobrança pendente. A execução é idempotente: pode ser repetida sem duplicar os registros principais.

## Configurar secrets no GitHub

No repositório `FernandeLuan/BuddyClass`, acesse **Settings → Secrets and variables → Actions → New repository secret** e configure:

| Secret | Uso |
|---|---|
| `SUPABASE_ACCESS_TOKEN` e `SUPABASE_PROJECT_ID` | Reutiliza os secrets já usados pelas migrations. O workflow busca temporariamente a chave secreta do Supabase pela Management API, mascara-a nos logs e a utiliza apenas no runner. |
| `QA_ADMIN_PASSWORD` | Senha exclusiva da conta `qa-admin@buddyclass.test` (mínimo 12 caracteres). |
| `QA_STUDENT_PASSWORD` | Senha exclusiva da conta `qa-student@buddyclass.test` (mínimo 12 caracteres). |
| `SENTRY_DSN` | Opcional: DSN do projeto Sentry para ativar monitoramento remoto de erros do frontend. |

As senhas de QA devem ser exclusivas, aleatórias e não reutilizadas em contas pessoais. A chave secreta do Supabase é obtida em tempo de execução pelo token de Management API, nunca é gravada no repositório nem enviada ao navegador. O token precisa ter permissão de leitura para API Keys e API Key Secrets.

## Criar a massa de QA e executar os testes

1. Abra **Actions → Buddy Class production QA → Run workflow**.
2. Selecione `seed-and-test`.
3. Use a URL padrão do Worker ou informe outra URL do ambiente.
4. Execute o workflow.

A rotina cria/atualiza as duas contas, a turma, o curso, o módulo, a atividade e a cobrança. Em seguida, o Playwright executa os mesmos cenários em Chromium mobile e WebKit (motor utilizado pelo Safari).

## Operações disponíveis

- `seed-and-test`: cria/atualiza a massa e executa os E2E.
- `seed-only`: cria/atualiza a massa sem iniciar navegador.
- `test-only`: executa os E2E usando a massa já criada.
- `cleanup`: remove somente as duas contas e os registros pertencentes à massa QA identificada no script.

Depois que a massa existir e as senhas de QA estiverem configuradas, cada deploy bem-sucedido do Worker dispara a suíte E2E em modo `test-only`. Se os secrets não estiverem configurados, a verificação automática pós-deploy será ignorada e não bloqueará a publicação.

## Monitoramento de erros

O SDK Sentry está integrado com coleta de dados pessoais desativada. Antes do envio, o evento é higienizado: usuário, URL com query string, cabeçalhos, corpo da requisição, breadcrumbs e mensagem original da exceção são removidos. O stack trace técnico permanece para permitir diagnóstico.

O monitoramento remoto só fica ativo depois de configurar `SENTRY_DSN` no GitHub. Sem DSN, o aplicativo continua funcionando normalmente, mas não envia eventos para um serviço externo.

## Evidências

Cada execução Playwright salva relatório HTML, screenshots e traces de falhas no artefato `buddyclass-mobile-qa-<run_id>`, disponível por 14 dias na execução do GitHub Actions.

## Limitações conhecidas

- Testes OAuth Google dependem de interação externa e não são automatizados nesta primeira suíte.
- Os cenários usam e-mail/senha exclusivos de QA; não substituem a homologação manual de OAuth, e-mail de convite e redefinição de senha.
- A automação roda em largura de iPhone, simulando Chromium e WebKit. O Safari e os gestos nativos ainda precisam de conferência no aparelho físico.

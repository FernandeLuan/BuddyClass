# Conectar o Buddy Class ao Supabase

Projeto dedicado: `nbtyuqpuwxlqzjmemgcf`  
Região: South America (São Paulo) — `sa-east-1`

## Estado de conexão

O repositório contém migrações SQL, mas elas ainda não foram aplicadas ao projeto remoto. O frontend também não está conectado por variáveis de ambiente verificadas. Não inserir dados reais de alunos nesta fase.

## Desenvolvimento local

1. Clone o repositório.
2. Instale dependências: `npm install`.
3. Copie `.env.example` para `.env.local`.
4. Preencha `VITE_SUPABASE_URL` com a URL do projeto.
5. Preencha `VITE_SUPABASE_PUBLISHABLE_KEY` com a chave publicável do projeto.
6. Execute `npm run dev`.

O arquivo `.env.local` é ignorado pelo Git e não deve ser enviado ao repositório.

## Variáveis

- `VITE_SUPABASE_URL`: URL do projeto.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: chave publicável `sb_publishable_...`.

A chave publicável pode ser usada no frontend somente com RLS revisada e habilitada em todas as tabelas expostas. Nunca use `service_role`, secret key, senha do banco ou Access Token no navegador.

## Migrações

Ordem de aplicação:

1. `supabase/migrations/202612120001_initial_schema.sql`
2. `supabase/migrations/202612120002_student_access_hardening.sql`\n3. `supabase/migrations/202612120003_secure_student_mutations.sql`

Aplicar somente no projeto dedicado Buddy Class, depois de revisar o SQL. Não aplicar em qualquer projeto que contenha dados de outro produto.

A versão inicial duplicada foi removida do repositório para evitar duas migrações com o mesmo identificador de versão.

## Autenticação e provisionamento

- Desabilitar cadastro público no Supabase Auth antes de abrir o acesso.
- Alunos devem ser convidados pelo administrador; não permitir que o usuário escolha ou altere seu papel.
- O primeiro administrador precisa ser promovido por operação confiável no SQL Editor após a criação da identidade do proprietário.
- Convites por e-mail exigem um mecanismo de envio seguro. Não configurar SMTP pago nem expor a chave administrativa no frontend.

## Publicação

Configure as mesmas variáveis na hospedagem e faça novo build. Não coloque credenciais no código-fonte.

## Validação obrigatória

A existência de variáveis configura o cliente, mas não comprova conectividade. Só marcar a conexão como validada após teste real de rede/autenticação.

Antes de dados reais, validar RLS com pelo menos:
- Administrador: consegue administrar os domínios autorizados.
- Aluno ativo: lê somente seus próprios dados e o conteúdo liberado para suas matrículas ativas.
- Aluno inativo: não acessa dados privados nem conteúdo da plataforma.
- Aluno A: não consegue consultar ou alterar respostas, cobranças, notificações ou dados do aluno B.

O plano gratuito não deve ser tratado como backup automático. Manter exportação operacional fora do banco e nunca armazenar dados pessoais de alunos no GitHub.

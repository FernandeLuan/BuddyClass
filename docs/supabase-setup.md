# Conectar o Buddy Class ao Supabase

Projeto: `nbtyuqpuwxlqzjmemgcf`
Região: South America (São Paulo) — `sa-east-1`

## Desenvolvimento local

1. Clone o repositório.
2. Instale dependências: `npm install`.
3. Copie `.env.example` para `.env.local`.
4. Preencha `VITE_SUPABASE_PUBLISHABLE_KEY` com a chave publicável do projeto.
5. Execute `npm run dev`.

O arquivo `.env.local` é ignorado pelo Git e não deve ser enviado ao repositório.

## Variáveis

- `VITE_SUPABASE_URL`: URL do projeto.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: chave publicável `sb_publishable_...`.

A chave publicável pode ser usada no frontend. Nunca use `service_role`, secret key, senha do banco ou Access Token no navegador.

## Publicação

Configure as mesmas variáveis no painel da hospedagem e faça novo build. Não coloque credenciais no código-fonte.

## Validação

A existência de variáveis configura o cliente, mas não comprova conectividade. Só marque a conexão como validada após teste real de rede/autenticação.

## Segurança antes de aplicar migrações

A migração inicial ainda precisa de revisão de autorização. O acesso dos alunos à biblioteca deve respeitar as unidades liberadas para suas matrículas. Não execute a migração até concluir a revisão e os testes de RLS.

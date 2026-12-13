# Conectar e provisionar o Buddy Class no Supabase

Projeto dedicado: \`nbtyuqpuwxlqzjmemgcf\`  
Região: South America (São Paulo) — \`sa-east-1\`

## Estado de conexão

As três migrations iniciais foram aplicadas no projeto remoto pelo workflow GitHub Actions **Apply Supabase migrations**, execução [49044489843](https://github.com/FernandeLuan/BuddyClass/actions/runs/49044489843), concluída com sucesso em 13/12/2026 UTC. A migração 202612130001_profiles_select_grant.sql corrigiu a leitura do perfil. A migração 202612130002_admin_operational_table_grants.sql foi aplicada automaticamente em 13/12/2026 pelo workflow 49050862096, com sucesso.

Isso confirma a aplicação das migrations, mas não confirma que existe uma conta de professor provisionada, que as variáveis do deploy estão corretas ou que o fluxo de autenticação foi validado com uma conta real.

## Variáveis do frontend

- \`VITE_SUPABASE_URL\`: URL do projeto.
- \`VITE_SUPABASE_PUBLISHABLE_KEY\`: chave publicável \`sb_publishable_...\`.

Configure essas variáveis no ambiente de build da hospedagem. A chave publicável pode estar no frontend apenas com RLS habilitada. Nunca coloque \`service_role\`, secret key, senha do banco ou Access Token no navegador ou no Git.

## Provisionar o primeiro professor

O cadastro público permanece desabilitado. O login exige uma identidade existente em Supabase Auth.

1. No Supabase Dashboard, abra **Authentication → Users** e crie o usuário do professor com o e-mail que será usado no Buddy Class.
2. Confirme o e-mail dessa identidade, conforme a configuração do projeto.
3. Abra o **SQL Editor** e execute o conteúdo de \`supabase/operations/01-promote-initial-admin.sql\`, substituindo \`SUBSTITUA_PELO_SEU_EMAIL\` pelo mesmo e-mail.
4. Execute a consulta de verificação comentada no final do script e confirme que \`profiles.role\` está como \`admin\`.
5. Entre no Buddy Class com esse e-mail e a senha criada no Auth.

**Importante:** o trigger \`handle_new_user()\` cria perfis novos com papel \`student\` por segurança. Criar uma identidade no Auth, por si só, não concede acesso de professor. Sem a promoção acima, a conta autenticará como aluno.

O script de promoção só altera o papel de um usuário que já existe. Ele não cria usuário, senha nem sessão e não deve ser executado com e-mail diferente do usado no login.

## Recuperar senha

A tela de login inclui solicitação de redefinição por e-mail. O link depende de URL de redirecionamento e entrega de e-mail corretamente configuradas no Supabase Auth. A solicitação não informa se o e-mail está cadastrado.

## Migrations aplicadas

1. \`202612120001_initial_schema.sql\`
2. \`202612120002_student_access_hardening.sql\`
3. \`202612120003_secure_student_mutations.sql\`

As próximas alterações no banco devem ser novas migrations versionadas. Não edite migrations que já foram aplicadas em produção. O workflow agora aplica novas migrations automaticamente em pushes à branch main que alterem supabase/migrations/**; também permanece disponível para execução manual.

## Publicação do frontend

O projeto Cloudflare Workers Builds está conectado ao repositório `FernandeLuan/BuddyClass`, branch `main`, com build e deploy configurados no próprio Cloudflare. O fluxo esperado é:

1. Um push na branch `main` inicia um build no Cloudflare.
2. O Cloudflare executa `npm run build` e `npx wrangler deploy`.
3. Acompanhe o resultado em Cloudflare Dashboard → Workers & Pages → buddyclass → Deployments.
4. Quando o deployment estiver Ready/Active, abra o endereço workers.dev e atualize a página.

As variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` devem permanecer nas Build variables do Cloudflare. Não são secrets do workflow de deploy do GitHub. O workflow GitHub manual redundante foi removido para evitar duas rotas de publicação. Não habilite um plano pago nem crie outro Worker para publicar o projeto.

## Segurança e validação

Antes de cadastrar alunos reais, validar Auth e RLS com contas separadas:
- Professor: administra os domínios autorizados.
- Aluno ativo: lê apenas seus próprios dados e conteúdo liberado para matrículas ativas.
- Aluno inativo: não acessa dados privados.
- Aluno A: não consulta nem altera dados de Aluno B.

Não habilitar cadastro público. Não expor a chave administrativa. O plano gratuito não deve ser tratado como backup automático.

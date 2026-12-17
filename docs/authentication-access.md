# Controle de acesso e autenticação

## Regras do Buddy Class

- O cadastro de alunos é iniciado pelo administrador.
- O cadastro cria a identidade no Supabase Auth e os registros em `profiles` e `student_profiles`.
- No convite por e-mail, o aluno define sua própria senha ao aceitar o convite.
- Um aluno com identidade Google já existente pode ser vinculado explicitamente pelo administrador; a senha não é alterada.
- Inativar ou reativar um aluno altera somente `student_profiles.account_status`. Essa ação não cria, remove nem redefine credenciais.

## Bloquear novas identidades OAuth sem convite

A migration `20261217004501_restrict_uninvited_oauth_signups.sql` cria a função e a migration `20261217004658_harden_oauth_hook_search_path.sql` fixa seu `search_path`. A função
`public.hook_restrict_uninvited_oauth_signups(jsonb)`. Ela rejeita a criação de novas identidades por provedores OAuth (por exemplo, Google) e permite o provedor `email`, usado pelos convites administrativos.

Depois de aplicar a migration, habilite o hook no Dashboard do Supabase:

1. Abra **Authentication → Hooks** no projeto.
2. Em **Before User Created**, escolha **Postgres Function**.
3. Selecione `public.hook_restrict_uninvited_oauth_signups` e habilite o hook.
4. Salve e teste com um e-mail Google que ainda não esteja cadastrado: a criação deve ser recusada. Um aluno já cadastrado deve continuar conseguindo entrar.

A função está instalada no banco, mas a seleção/ativação do hook é uma configuração do Auth no Dashboard; não é feita pela migration.

## Recuperação de senha

Alunos que entram por e-mail podem usar **Esqueci minha senha** na tela de login para receber um link de redefinição. O administrador não deve definir nem compartilhar senhas temporárias genéricas.

Alunos vinculados a uma conta Google podem continuar usando Google. Vincular a conta não cria uma senha Google nem altera uma senha de e-mail existente.


## Entrega de convites por e-mail

O SMTP padrão do Supabase é limitado para testes. O limite atual documentado é de 2 e-mails por hora por projeto, e ele só entrega mensagens para endereços autorizados da equipe do projeto. Quando o limite é excedido, Auth retorna `429 over_email_send_rate_limit`; quando o destinatário não é permitido, retorna `email_address_not_authorized`.

Para convidar alunos externos, configure um provedor SMTP próprio em **Authentication → SMTP Settings**. Depois, confirme remetente/domínio e ajuste o limite em **Authentication → Rate Limits**. Não desative a confirmação de e-mail como forma de contornar esse limite: isso poderia confirmar endereços sem provar que o aluno controla a caixa postal.

O Buddy Class diferencia esses erros no formulário:
- Limite de envio excedido: aguardar a janela ou configurar SMTP próprio.
- Endereço não autorizado no SMTP padrão: configurar SMTP próprio para convidar endereços externos.

# Conectar e provisionar o Buddy Class no Supabase

Projeto: `nbtyuqpuwxlqzjmemgcf`  
Região: South America (São Paulo) — `sa-east-1`

## Estado confirmado em 15/12/2026

O projeto está ativo (`ACTIVE_HEALTHY`). O histórico remoto registra migrations até `20261215164500_class_weekly_schedule_management`.

A PR #41 acrescenta a migration `20261215180000_editable_finance_and_recurrences.sql`, que ainda precisa ser aplicada em produção. O procedimento de conferência com `--dry-run` e aplicação manual está em [manual-release.md](manual-release.md).

## Variáveis do frontend

- `VITE_SUPABASE_URL`: `https://nbtyuqpuwxlqzjmemgcf.supabase.co`.
- `VITE_SUPABASE_PUBLISHABLE_KEY`: chave publicável `sb_publishable_...`.

Configure-as em `.env.local` para o build local e no ambiente de build do Cloudflare, se esse ambiente continuar sendo usado. A chave publicável pode estar no frontend somente com RLS habilitada. Nunca coloque `service_role`, secret key, senha do banco ou Access Token no navegador ou no Git.

## Provisionar o primeiro professor

O cadastro público permanece desabilitado. O login exige uma identidade existente em Supabase Auth.

1. No Supabase Dashboard, abra **Authentication → Users** e crie o usuário do professor com o e-mail que será usado no Buddy Class.
2. Confirme o e-mail dessa identidade, conforme a configuração do Auth.
3. Abra o **SQL Editor** e execute o conteúdo de `supabase/operations/01-promote-initial-admin.sql`, substituindo `SUBSTITUA_PELO_SEU_EMAIL` pelo mesmo e-mail.
4. Confirme que `profiles.role` ficou como `admin`.
5. Entre no Buddy Class com essa conta.

O trigger `handle_new_user()` cria perfis novos com papel `student` por segurança. Criar uma identidade no Auth, por si só, não concede acesso de professor. O script de promoção só altera o papel de um usuário existente; não cria usuário, senha nem sessão.

## Recuperar senha

A tela de login inclui solicitação de redefinição por e-mail. O link depende de URL de redirecionamento e entrega de e-mail corretamente configuradas no Supabase Auth. A solicitação não informa se o e-mail está cadastrado.

## Segurança e validação

Antes de cadastrar alunos reais, validar Auth e RLS com contas separadas:
- Professor: administra os domínios autorizados.
- Aluno ativo: lê apenas os próprios dados e conteúdo liberado para matrículas ativas.
- Aluno inativo: não acessa dados privados.
- Aluno A: não consulta nem altera dados de Aluno B.

Não habilitar cadastro público. Não expor a chave administrativa. O plano gratuito não deve ser tratado como backup automático.

Para publicação, use sempre o roteiro [Publicação manual do Buddy Class](manual-release.md).

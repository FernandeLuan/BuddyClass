# Login por biometria (Passkeys)

O Buddy Class suporta o fluxo de passkeys do Supabase JS. Passkeys são credenciais WebAuthn protegidas pelo autenticador do aparelho ou por um gerenciador de credenciais. Face ID, Touch ID, biometria Android ou PIN desbloqueiam a credencial local; o app nunca recebe a digital nem a imagem facial.

## Configuração necessária no Supabase

O suporte do Supabase JS está marcado como experimental. Antes de ativar em produção:

1. Abra o projeto `nbtyuqpuwxlqzjmemgcf` no Supabase.
2. Vá a **Authentication → Passkeys** e habilite a autenticação por passkey.
3. Configure:
   - Relying Party Display Name: `Buddy Class`
   - Relying Party ID: `buddyclass.luan-fernande2001.workers.dev`
   - Relying Party Origins: `https://buddyclass.luan-fernande2001.workers.dev`
4. Salve e confirme que o recurso está habilitado antes de solicitar cadastro por qualquer conta.

**Atenção:** o RP ID deve permanecer estável. Alterá-lo depois invalida as passkeys já cadastradas e exige novo cadastro em cada aparelho.

## Como usar

- O aluno ou professor entra inicialmente com Google ou e-mail/senha.
- Na área **Sistema** (professor) ou no início do painel do aluno, use **Ativar biometria neste aparelho**.
- O navegador apresenta a janela nativa do aparelho. A pessoa confirma com Face ID, Touch ID, biometria, PIN ou gerenciador compatível.
- Na próxima entrada, selecione **Entrar com biometria ou passkey**.

O usuário ainda pode continuar com Google ou e-mail/senha como alternativa. Recomenda-se cadastrar mais de uma passkey (por exemplo, telefone e computador) e manter a opção de recuperação.

## Limitações

- É necessário HTTPS e um navegador com WebAuthn.
- A primeira passkey só pode ser cadastrada depois de entrar numa conta confirmada.
- O recurso de passkeys do Supabase ainda é experimental; manter o login tradicional evita bloquear o acesso enquanto a configuração estiver pendente.

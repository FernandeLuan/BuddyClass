import { useState, type FormEvent } from "react";
import { supabase } from "../../../../lib/supabase";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";

type PasswordRecoveryPageProps = {
  onComplete: () => void;
  onCancel: () => void;
};

export function PasswordRecoveryPage({ onComplete, onCancel }: PasswordRecoveryPageProps) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    setError("");

    if (password.length < 8) {
      setError("Use uma senha com pelo menos 8 caracteres.");
      return;
    }
    if (password !== confirmation) {
      setError("As senhas não são iguais.");
      return;
    }

    setBusy(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        setError("Não foi possível atualizar a senha. Solicite um novo link e tente novamente.");
        return;
      }
      onComplete();
    } catch {
      setError("Não foi possível conectar para atualizar a senha.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-screen auth-screen--mobile">
      <section className="auth-experience auth-experience--mobile">
        <div className="auth-card auth-card--mobile">
          <div className="auth-card__intro">
            <span className="auth-eyebrow">RECUPERAÇÃO DE ACESSO</span>
            <h1>Crie uma nova senha</h1>
            <p>Escolha uma senha nova para sua conta Buddy Class.</p>
          </div>
          <form className="auth-form" onSubmit={submit}>
            <FormField label="Nova senha" htmlFor="new-password" hint="Use pelo menos 8 caracteres.">
              <input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                minLength={8}
                required
              />
            </FormField>
            <FormField label="Confirme a nova senha" htmlFor="confirm-password">
              <input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                minLength={8}
                required
              />
            </FormField>
            {error ? <p className="auth-error" role="alert">{error}</p> : null}
            <Button type="submit" isLoading={busy} loadingLabel="Salvando senha...">
              Salvar nova senha
            </Button>
            <button className="auth-forgot" type="button" onClick={onCancel}>
              Voltar ao login
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}

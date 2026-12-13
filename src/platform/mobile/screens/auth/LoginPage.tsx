import { useState, type FormEvent } from "react";
import { isSupabaseConfigured, supabase } from "../../../../lib/supabase";
import { BuddyMascot3D } from "../../../../components/mascot/BuddyMascot3D";
import { Button } from "../../../../components/ui/Button";

type LoginPageProps = { onSignedIn: () => void };

export function LoginPage({ onSignedIn }: LoginPageProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError("");
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (authError) {
        setError(
          authError.message === "Invalid login credentials"
            ? "E-mail ou senha incorretos."
            : "Não foi possível entrar. Verifique os dados e tente novamente.",
        );
        return;
      }
      onSignedIn();
    } catch {
      setError("Não foi possível conectar. Verifique sua internet e tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-screen">
      <section className="auth-experience">
        <div className="auth-story">
          <span className="auth-story__eyebrow">ENGLISH, ONE STEP AT A TIME</span>
          <h1>Aprender inglês pode ser mais leve.</h1>
          <p>Um espaço para organizar suas aulas, praticar e acompanhar cada conquista.</p>
          <BuddyMascot3D size="large" mode="idle" />
        </div>

        <div className="auth-card">
          <div className="auth-card__mascot">
            <BuddyMascot3D size="medium" mode="idle" />
          </div>
          <div className="auth-card__intro">
            <span className="auth-eyebrow">BEM-VINDO DE VOLTA</span>
            <h2>Entre no Buddy Class</h2>
            <p>Acesse seu espaço de aulas de inglês.</p>
          </div>

          {!isSupabaseConfigured ? (
            <div className="auth-notice" role="status">
              <strong>Configuração necessária</strong>
              <span>
                O acesso ainda não está conectado ao Supabase. Configure VITE_SUPABASE_URL e
                VITE_SUPABASE_PUBLISHABLE_KEY no ambiente de publicação para ativar o login.
              </span>
            </div>
          ) : (
            <form className="auth-form" onSubmit={submit}>
              <label htmlFor="login-email">E-mail</label>
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                inputMode="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
              <label htmlFor="login-password">Senha</label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              {error ? <p className="auth-error" role="alert">{error}</p> : null}
              <Button type="submit" isLoading={busy} loadingLabel="Entrando..." className="auth-submit">
                Entrar
              </Button>
              <p className="auth-form__hint">O acesso é criado pelo administrador. Não há cadastro público.</p>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}

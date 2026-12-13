import "../../styles/mobile.css";
import { useState, type FormEvent } from "react";
import { isSupabaseConfigured, supabase } from "../../../../lib/supabase";
import { BuddyMascot3D } from "../../../../components/mascot/BuddyMascot3D";
import { Button } from "../../../../components/ui/Button";

type LoginPageProps = { onSignedIn: () => void };

function getLoginError(code: string, message: string) {
  if (code === "email_not_confirmed" || /email not confirmed/i.test(message)) {
    return "Seu e-mail ainda não foi confirmado. Verifique a caixa de entrada e a pasta de spam.";
  }
  if (code === "too_many_requests" || /rate limit/i.test(message)) {
    return "Houve muitas tentativas em sequência. Aguarde alguns minutos e tente novamente.";
  }
  if (code === "invalid_credentials" || /invalid login credentials/i.test(message)) {
    return "E-mail ou senha incorretos. Confira os dados ou use “Esqueci minha senha”.";
  }
  if (code === "signup_disabled") {
    return "O cadastro público está desativado. A conta precisa ser criada pelo administrador.";
  }
  return "Não foi possível entrar. Confira sua conexão e os dados informados.";
}

export function LoginPage({ onSignedIn }: LoginPageProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError) {
        setError(getLoginError(String(authError.code ?? ""), authError.message));
        return;
      }

      if (!data.session) {
        setError("A autenticação não criou uma sessão. Confirme se o e-mail da conta já foi validado.");
        return;
      }

      onSignedIn();
    } catch {
      setError("Não foi possível conectar ao Buddy Class. Verifique a internet e tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  async function recoverPassword() {
    if (!supabase || !email.trim() || recovering) {
      setError("Informe seu e-mail para receber o link de redefinição de senha.");
      return;
    }

    setRecovering(true);
    setError("");
    setNotice("");

    try {
      const { error: recoveryError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin,
      });
      if (recoveryError) {
        setError("Não foi possível solicitar a redefinição agora. Tente novamente mais tarde.");
      } else {
        setNotice("Se houver uma conta com esse e-mail, enviaremos um link para redefinir a senha. Confira também a pasta de spam.");
      }
    } catch {
      setError("Não foi possível conectar para enviar o link. Verifique sua internet.");
    } finally {
      setRecovering(false);
    }
  }

  return (
    <main className="auth-screen auth-screen--mobile">
      <section className="auth-experience auth-experience--mobile">
        <div className="auth-card auth-card--mobile">
          <div className="auth-card__mascot auth-card__mascot--mobile">
            <BuddyMascot3D size="medium" mode="idle" interactive={false} />
          </div>

          <div className="auth-card__intro">
            <span className="auth-eyebrow">BEM-VINDO DE VOLTA</span>
            <h1>Entre no Buddy Class</h1>
            <p>Acesse seu espaço de aulas de inglês.</p>
          </div>

          {!isSupabaseConfigured ? (
            <div className="auth-notice" role="status">
              <strong>Configuração necessária</strong>
              <span>
                O acesso ainda não está conectado ao Supabase. Configure as variáveis
                VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no ambiente de publicação.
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
                placeholder="seuemail@exemplo.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />

              <label htmlFor="login-password">Senha</label>
              <div className="auth-password-field">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Digite sua senha"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
                <button
                  className="auth-password-toggle"
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                  aria-pressed={showPassword}
                >
                  <i className={showPassword ? "fa-solid fa-eye-slash" : "fa-solid fa-eye"} aria-hidden="true" />
                </button>
              </div>

              {error ? <p className="auth-error" role="alert">{error}</p> : null}
              {notice ? <p className="auth-success" role="status">{notice}</p> : null}

              <Button type="submit" isLoading={busy} loadingLabel="Entrando..." className="auth-submit">
                Entrar
              </Button>

              <button
                className="auth-forgot"
                type="button"
                onClick={recoverPassword}
                disabled={recovering}
              >
                {recovering ? "Enviando link..." : "Esqueci minha senha"}
              </button>

              <p className="auth-form__hint">
                O acesso é criado pelo administrador. Não há cadastro público.
              </p>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}

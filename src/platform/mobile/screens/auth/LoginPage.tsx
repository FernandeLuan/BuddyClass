import { useState, type FormEvent } from "react";
import { isSupabaseConfigured, supabase } from "../../../../lib/supabase";
import { BuddyMascot } from "../../../../components/mascot/BuddyMascot";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";

type LoginPageProps = { onSignedIn: () => void };
type AuthProvider = "apple" | "google";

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
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState<AuthProvider | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || busy || oauthBusy) return;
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

  async function signInWithProvider(provider: AuthProvider) {
    if (!supabase || busy || oauthBusy) return;
    setOauthBusy(provider);
    setError("");
    setNotice("");

    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: window.location.origin,
          ...(provider === "google" ? { queryParams: { prompt: "select_account" } } : {}),
        },
      });

      if (oauthError) {
        setError(
          provider === "apple"
            ? "Não foi possível entrar com Apple. Verifique se o provedor Apple está ativado no Supabase."
            : "Não foi possível entrar com Google. Verifique se o provedor Google está ativado no Supabase.",
        );
        setOauthBusy(null);
      }
    } catch {
      setError(
        provider === "apple"
          ? "Não foi possível iniciar o acesso com Apple. Verifique sua conexão e tente novamente."
          : "Não foi possível iniciar o acesso com Google. Verifique sua conexão e tente novamente.",
      );
      setOauthBusy(null);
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
    <main className="auth-screen auth-login">
      <div className="auth-login__layout">
        <section className="auth-login__hero" aria-label="Apresentação do Buddy Class">
          <div className="auth-login__sun" aria-hidden="true" />
          <div className="auth-login__hill auth-login__hill--back" aria-hidden="true" />
          <div className="auth-login__hill auth-login__hill--front" aria-hidden="true" />

          <div className="auth-login__hero-content">
            <div className="auth-login__brand">
              <span className="auth-login__brand-mark" aria-hidden="true">
                <i className="fa-solid fa-book-open" />
              </span>
              <span>Buddy Class</span>
            </div>

            <div className="auth-login__hero-copy">
              <span>APRENDA INGLÊS NO SEU RITMO</span>
              <h2>Um passo de cada vez. Uma conquista por aula.</h2>
            </div>

            <div className="auth-login__mascot" aria-hidden="true">
              <BuddyMascot size="large" decorative />
            </div>

            <span className="auth-login__hero-caption" aria-hidden="true">Your next chapter starts here.</span>
          </div>
        </section>

        <section className="auth-login__panel" aria-labelledby="login-title">
          <div className="auth-login__panel-inner">
            <header className="auth-login__intro">
              <span className="auth-login__eyebrow">BEM-VINDO AO BUDDY CLASS</span>
              <h1 id="login-title">Que bom ter você aqui!</h1>
              <p>Entre para continuar sua jornada de inglês.</p>
            </header>

            {error ? <p className="auth-error auth-login__message" role="alert">{error}</p> : null}
            {notice ? <p className="auth-success auth-login__message" role="status">{notice}</p> : null}

            {!isSupabaseConfigured ? (
              <div className="auth-notice" role="status">
                <strong>Configuração necessária</strong>
                <span>
                  O acesso ainda não está conectado ao Supabase. Configure as variáveis
                  VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY no ambiente de publicação.
                </span>
              </div>
            ) : showEmailForm ? (
              <div className="auth-login__email-panel" id="email-login">
                <button
                  className="auth-login__back"
                  type="button"
                  onClick={() => {
                    setShowEmailForm(false);
                    setError("");
                    setNotice("");
                  }}
                >
                  <i className="fa-solid fa-arrow-left" aria-hidden="true" />
                  Voltar às opções de acesso
                </button>

                <form className="auth-form auth-login__form" onSubmit={submit}>
                  <FormField label="E-mail" htmlFor="login-email">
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
                  </FormField>

                  <FormField label="Senha" htmlFor="login-password">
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
                  </FormField>

                  <Button
                    type="submit"
                    isLoading={busy}
                    loadingLabel="Entrando..."
                    className="auth-submit"
                  >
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
                </form>
              </div>
            ) : (
              <div className="auth-login__providers">
                <button
                  className="auth-provider auth-provider--apple"
                  type="button"
                  onClick={() => void signInWithProvider("apple")}
                  disabled={Boolean(oauthBusy)}
                >
                  {oauthBusy === "apple" ? (
                    <span className="auth-provider__spinner" aria-hidden="true" />
                  ) : (
                    <i className="fa-brands fa-apple" aria-hidden="true" />
                  )}
                  <span>{oauthBusy === "apple" ? "Conectando à Apple..." : "Continuar com Apple"}</span>
                </button>

                <button
                  className="auth-provider auth-provider--google"
                  type="button"
                  onClick={() => void signInWithProvider("google")}
                  disabled={Boolean(oauthBusy)}
                >
                  {oauthBusy === "google" ? (
                    <span className="auth-provider__spinner" aria-hidden="true" />
                  ) : (
                    <svg className="auth-provider__google-logo" viewBox="0 0 48 48" aria-hidden="true">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.08-.4-4.55H24v9.02h12.9c-.58 2.96-2.25 5.47-4.75 7.15l7.35 5.7c4.3-3.97 6.48-9.82 6.48-17.32Z" />
                      <path fill="#FBBC05" d="M10.54 28.59A14.5 14.5 0 0 1 9.75 24c0-1.59.27-3.13.77-4.59l-7.98-6.2A23.9 23.9 0 0 0 0 24c0 3.88.93 7.55 2.56 10.78l7.98-6.19Z" />
                      <path fill="#34A853" d="M24 48c6.47 0 11.91-2.13 15.87-6.13l-7.35-5.7c-2.04 1.37-4.65 2.17-8.52 2.17-6.26 0-11.57-4.22-13.46-9.94l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
                    </svg>
                  )}
                  <span>{oauthBusy === "google" ? "Conectando ao Google..." : "Continuar com Google"}</span>
                </button>

                <div className="auth-login__divider" role="separator"><span>ou</span></div>

                <button
                  className="auth-login__email-trigger"
                  type="button"
                  onClick={() => setShowEmailForm(true)}
                  aria-expanded={showEmailForm}
                  aria-controls="email-login"
                >
                  <i className="fa-regular fa-envelope" aria-hidden="true" />
                  <span>Continuar com e-mail</span>
                  <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                </button>
              </div>
            )}

            <p className="auth-login__legal">
              Acesso privado para professores e alunos. Novas contas são liberadas pelo administrador.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}

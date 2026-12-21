import { useEffect, useRef, useState, type FormEvent } from "react";
import { decodeAuthRedirectMessage } from "../../../../features/auth/redirectError";
import { isSupabaseConfigured, supabase } from "../../../../lib/supabase";
import { BuddyMascot } from "../../../../components/mascot/BuddyMascot";
import { Button } from "../../../../components/ui/Button";
import { FormField } from "../../../../components/ui/FormField";

type LoginPageProps = { onSignedIn: () => void; isVerifyingAccess?: boolean };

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

function getPasskeyLoginError(code: string, name = "") {
  if (code === "passkey_disabled") {
    return "Passkeys ainda estão desativadas no Supabase. No projeto Buddy Class, abra Authentication → Passkeys, habilite o recurso e configure o RP ID como buddyclass.luan-fernande2001.workers.dev e a origem https://buddyclass.luan-fernande2001.workers.dev.";
  }
  if (code === "webauthn_credential_not_found") {
    return "Nenhuma passkey foi encontrada para esta conta. Entre com Google ou link por e-mail e cadastre este aparelho em Configurações → Segurança e acesso.";
  }
  if (code === "webauthn_challenge_expired") {
    return "A solicitação de biometria expirou. Toque novamente em Entrar com biometria.";
  }
  if (code === "webauthn_verification_failed") {
    return "O Supabase não validou a passkey. Confira o RP ID e a origem configurados em Authentication → Passkeys.";
  }
  if (
    name === "NotAllowedError" ||
    name === "AbortError" ||
    code === "ERROR_CEREMONY_ABORTED"
  ) {
    return "A solicitação de biometria foi cancelada ou expirou. Tente novamente.";
  }
  return "Não foi possível validar a passkey. Tente novamente ou entre com Google/e-mail.";
}


export function LoginPage({ onSignedIn, isVerifyingAccess = false }: LoginPageProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [magicLinkBusy, setMagicLinkBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [oauthBusy, setOauthBusy] = useState(false);
  const [passkeyBusy, setPasskeyBusy] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const passkeyAbortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const hash = window.location.hash.startsWith("#")
      ? window.location.hash.slice(1)
      : window.location.hash;
    const params = new URLSearchParams(window.location.search);
    new URLSearchParams(hash).forEach((value, key) => params.set(key, value));
    const description = params.get("error_description");
    if (!description) return;

    const message = decodeAuthRedirectMessage(description);
    const normalizedMessage = message.toLocaleLowerCase("pt-BR");
    setError(/not authorized|não foi autorizado|before user created|hook/i.test(normalizedMessage)
      ? "Este e-mail ainda não tem acesso autorizado ao Buddy Class. Peça ao administrador para cadastrar seu aluno antes de entrar com Google."
      : message);

    window.history.replaceState({}, document.title, window.location.pathname);
  }, []);

  useEffect(() => {
    const clearInterruptedAuthentication = () => {
      if (document.visibilityState !== "visible") return;

      // Keep the loading state while Supabase is processing a real OAuth callback.
      const callbackParams = new URLSearchParams(window.location.search);
      new URLSearchParams(window.location.hash.replace(/^#/, "")).forEach((value, key) => {
        callbackParams.set(key, value);
      });
      if (
        callbackParams.has("code") ||
        callbackParams.has("access_token") ||
        callbackParams.has("refresh_token")
      ) {
        return;
      }

      if (!oauthBusy) return;

      // Safari can restore this screen from its back-forward cache with React state intact.
      // OAuth has no pending browser ceremony once the user returns without a callback.
      setOauthBusy(false);
      setError((currentError) =>
        currentError || "A autenticação foi interrompida antes da conclusão. Você pode tentar novamente.",
      );
    };

    window.addEventListener("pageshow", clearInterruptedAuthentication);
    window.addEventListener("focus", clearInterruptedAuthentication);
    document.addEventListener("visibilitychange", clearInterruptedAuthentication);

    return () => {
      window.removeEventListener("pageshow", clearInterruptedAuthentication);
      window.removeEventListener("focus", clearInterruptedAuthentication);
      document.removeEventListener("visibilitychange", clearInterruptedAuthentication);
    };
  }, [oauthBusy]);

  useEffect(() => {
    const abortPasskeyWhenLeavingPage = () => {
      // Do not clear passkeyBusy merely on focus: iOS may still be completing Face ID.
      // A real page navigation means the current WebAuthn ceremony should be cancelled.
      passkeyAbortControllerRef.current?.abort();
    };

    window.addEventListener("pagehide", abortPasskeyWhenLeavingPage);
    return () => window.removeEventListener("pagehide", abortPasskeyWhenLeavingPage);
  }, []);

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

  async function sendMagicLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || magicLinkBusy || !email.trim()) return;
    setMagicLinkBusy(true);
    setError("");
    setNotice("");
    try {
      const { error: linkError } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          shouldCreateUser: false,
          emailRedirectTo: window.location.origin,
        },
      });
      if (linkError) {
        setError(
          String(linkError.code ?? "") === "too_many_requests" || /rate limit/i.test(linkError.message)
            ? "Você solicitou muitos links em sequência. Aguarde um minuto e tente novamente."
            : "Não foi possível enviar o link agora. Confira o e-mail e tente novamente.",
        );
      } else {
        setNotice("Se este e-mail estiver cadastrado e ativo no Buddy Class, enviaremos um link de acesso. Confira sua caixa de entrada e o spam.");
      }
    } catch {
      setError("Não foi possível conectar para enviar o link. Verifique sua internet.");
    } finally {
      setMagicLinkBusy(false);
    }
  }

  async function signInWithGoogle() {
    if (!supabase || busy || oauthBusy) return;
    setOauthBusy(true);
    setError("");
    setNotice("");

    try {
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin,
          queryParams: { prompt: "select_account" },
        },
      });

      if (oauthError) {
        setError(/hook|not authorized|403/i.test(oauthError.message)
          ? "Este e-mail ainda não tem acesso autorizado ao Buddy Class. Peça ao administrador para cadastrar seu aluno antes de entrar com Google."
          : "Não foi possível entrar com Google. Verifique se o provedor está ativado no Supabase.");
        setOauthBusy(false);
      }
    } catch {
      setError("Não foi possível iniciar o acesso com Google. Verifique sua conexão e tente novamente.");
      setOauthBusy(false);
    }
  }

  async function signInWithPasskey() {
    if (!supabase || busy || oauthBusy || passkeyBusy) return;
    const abortController = new AbortController();
    passkeyAbortControllerRef.current = abortController;
    setPasskeyBusy(true);
    setError("");
    setNotice("");
    try {
      const { data, error: passkeyError } = await supabase.auth.signInWithPasskey({
        options: { signal: abortController.signal },
      });
      if (passkeyError) {
        setError(getPasskeyLoginError(String(passkeyError.code ?? ""), passkeyError.name));
        return;
      }
      if (data.session) onSignedIn();
      else setError("A autenticação por passkey não retornou uma sessão válida.");
    } catch (cause) {
      const issue = cause as { code?: string; name?: string };
      setError(getPasskeyLoginError(String(issue.code ?? ""), String(issue.name ?? "")));
    } finally {
      if (passkeyAbortControllerRef.current === abortController) {
        passkeyAbortControllerRef.current = null;
      }
      setPasskeyBusy(false);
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
          <div className="auth-login__hero-content">
            <div className="auth-login__brand">
              <span className="auth-login__brand-mark" aria-hidden="true">
                <i className="fa-solid fa-book-open" />
              </span>
              <span>Buddy Class</span>
            </div>

            <div className="auth-login__hero-copy">
              <span>APRENDA INGLÊS NO SEU RITMO</span>
              <h2>Seu inglês começa aqui.</h2>
            </div>

            <div className="auth-login__mascot" aria-hidden="true">
              <BuddyMascot size="large" decorative />
            </div>
          </div>
        </section>

        <section className="auth-login__panel" aria-labelledby="login-title">
          <div className="auth-login__panel-inner">
            <header className="auth-login__intro">
              <span className="auth-login__eyebrow">SEU ESPAÇO DE APRENDIZADO</span>
              <h1 id="login-title">Vamos começar?</h1>
              <p>Entre na sua conta para acessar suas aulas.</p>
            </header>

            {error ? <p className="auth-error auth-login__message" role="alert">{error}</p> : null}
            {notice ? <p className="auth-success auth-login__message" role="status">{notice}</p> : null}

            {isVerifyingAccess ? (
              <div className="auth-login__verifying" role="status" aria-live="polite" aria-busy="true">
                <div className="auth-login__verifying-lines" aria-hidden="true">
                  <span className="auth-login__verifying-line auth-login__verifying-line--long"/>
                  <span className="auth-login__verifying-line auth-login__verifying-line--short"/>
                </div>
                <strong>Validando seu acesso...</strong>
                <p>Estamos confirmando sua conta e preparando sua área do Buddy Class.</p>
              </div>
            ) : !isSupabaseConfigured ? (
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
                    setShowPasswordForm(false);
                    setError("");
                    setNotice("");
                  }}
                >
                  <i className="fa-solid fa-arrow-left" aria-hidden="true" />
                  Voltar às opções de acesso
                </button>

                <form className="auth-form auth-login__form" onSubmit={sendMagicLink}>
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
                  <Button type="submit" isLoading={magicLinkBusy} loadingLabel="Enviando link..." className="auth-submit">
                    Enviar link de acesso
                  </Button>
                </form>

                <button
                  className="auth-forgot"
                  type="button"
                  onClick={() => {
                    setShowPasswordForm((value) => !value);
                    setError("");
                    setNotice("");
                  }}
                  aria-expanded={showPasswordForm}
                >
                  {showPasswordForm ? "Ocultar acesso por senha" : "Entrar com senha"}
                </button>

                {showPasswordForm ? (
                  <form className="auth-form auth-login__form" onSubmit={submit}>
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
                    <Button type="submit" isLoading={busy} loadingLabel="Entrando..." className="auth-submit">
                      Entrar com senha
                    </Button>
                    <button className="auth-forgot" type="button" onClick={recoverPassword} disabled={recovering}>
                      {recovering ? "Enviando link..." : "Esqueci minha senha"}
                    </button>
                  </form>
                ) : null}
              </div>
            ) : (
              <div className="auth-login__providers">
                {typeof window !== "undefined" && window.isSecureContext && "PublicKeyCredential" in window ?  
                  <button
                                    className="auth-provider auth-provider--passkey"
                                    type="button"
                                    onClick={() => void signInWithPasskey()}
                                    disabled={passkeyBusy || busy || oauthBusy}
                                  >
                                    {passkeyBusy ? (
                                      <span className="auth-provider__spinner" aria-hidden="true" />
                                    ) : (
                                      <i className="fa-solid fa-fingerprint" aria-hidden="true" />
                                    )}
                                    <span>{passkeyBusy ? "Validando biometria..." : "Entrar com biometria ou passkey"}</span>
                                  </button>
                : null}
                <button
                  className="auth-provider auth-provider--google"
                  type="button"
                  onClick={() => void signInWithGoogle()}
                  disabled={oauthBusy}
                >
                  {oauthBusy ? (
                    <span className="auth-provider__spinner" aria-hidden="true" />
                  ) : (
                    <svg className="auth-provider__google-logo" viewBox="0 0 48 48" aria-hidden="true">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.08-.4-4.55H24v9.02h12.9c-.58 2.96-2.25 5.47-4.75 7.15l7.35 5.7c4.3-3.97 6.48-9.82 6.48-17.32Z" />
                      <path fill="#FBBC05" d="M10.54 28.59A14.5 14.5 0 0 1 9.75 24c0-1.59.27-3.13.77-4.59l-7.98-6.2A23.9 23.9 0 0 0 0 24c0 3.88.93 7.55 2.56 10.78l7.98-6.19Z" />
                      <path fill="#34A853" d="M24 48c6.47 0 11.91-2.13 15.87-6.13l-7.35-5.7c-2.04 1.37-4.65 2.17-8.52 2.17-6.26 0-11.57-4.22-13.46-9.94l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
                    </svg>
                  )}
                  <span>{oauthBusy ? "Conectando ao Google..." : "Continuar com Google"}</span>
                </button>

                <div className="auth-login__divider" role="separator"><span>ou</span></div>

                <button
                  className="auth-login__email-trigger"
                  type="button"
                  onClick={() => setShowEmailForm(true)}
                >
                  <i className="fa-regular fa-envelope" aria-hidden="true" />
                  <span>Entrar com e-mail</span>
                  <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                </button>
              </div>
            )}

            <p className="auth-login__legal">
              Acesso exclusivo para professores e alunos convidados.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}

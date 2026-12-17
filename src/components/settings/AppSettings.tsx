import { useEffect, useState, type ReactNode } from "react";
import { enableDevicePushNotifications } from "../../features/notifications/push";
import { useFeedback } from "../feedback/FeedbackProvider";
import { Modal } from "../ui/Modal";
import { PasskeyManager } from "../auth/PasskeyManager";
import { SystemPage } from "../../platform/mobile/screens/admin/SystemPage";
import { CalendarSubscriptionSettings } from "../calendar/CalendarSubscriptionSettings";
import { useLanguage } from "../../i18n/LanguageProvider";

type AppSettingsProps = {
  userId: string;
  onSignOut: () => void;
  placement?: "header" | "inline";
  showInlineHeading?: boolean;
  showSignOut?: boolean;
};

type ThemeMode = "system" | "light" | "dark";

function readThemeMode(): ThemeMode {
  try {
    const stored = window.localStorage.getItem("buddyclass-theme-mode");
    if (stored === "system" || stored === "light" || stored === "dark") return stored;
    if (window.localStorage.getItem("buddyclass-theme") === "dark") return "dark";
  } catch {}
  return "system";
}

function applyTheme(mode: ThemeMode, prefersDark: boolean) {
  document.documentElement.dataset.theme = mode === "system" ? (prefersDark ? "dark" : "light") : mode;
}

function SettingsCard({ icon, title, description, children, danger = false, className = "" }: {
  icon: string; title: string; description: string; children: ReactNode; danger?: boolean; className?: string;
}) {
  return (
    <details className={"app-settings-section app-settings-card " + className + (danger ? " app-settings-card--danger" : "")}>
      <summary className="app-settings-card__summary">
        <span className="app-settings-card__icon" aria-hidden="true"><i className={"fa-solid " + icon}/></span>
        <span className="app-settings-card__copy"><strong>{title}</strong><small>{description}</small></span>
        <i className="fa-solid fa-chevron-down app-settings-card__chevron" aria-hidden="true"/>
      </summary>
      <div className="app-settings-card__body">{children}</div>
    </details>
  );
}

type AppSettingsSignOutProps = { onSignOut: () => void };

export function AppSettingsSignOut({ onSignOut }: AppSettingsSignOutProps) {
  const { confirm } = useFeedback();
  const { t } = useLanguage();

  async function requestSignOut() {
    const accepted = await confirm({
      title: t("Sair do Buddy Class?"),
      description: t("Sua sessão será encerrada neste dispositivo. Você poderá entrar novamente com sua conta."),
      confirmLabel: t("Sair da conta"),
      tone: "danger",
      icon: "fa-arrow-right-from-bracket",
    });
    if (accepted) onSignOut();
  }

  return (
    <button
      type="button"
      className="app-settings-signout app-settings-signout--footer"
      onClick={() => void requestSignOut()}
    >
      <i className="fa-solid fa-arrow-right-from-bracket" aria-hidden="true" />
      {t("Sair da conta")}
    </button>
  );
}

export function AppSettings({
  userId,
  onSignOut,
  placement = "header",
  showInlineHeading = true,
  showSignOut = true,
}: AppSettingsProps) {
  const { language, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => readThemeMode());
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatus, setPushStatus] = useState("");

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyTheme(theme, media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [theme]);

  function selectTheme(next: ThemeMode) {
    setTheme(next);
    applyTheme(next, window.matchMedia("(prefers-color-scheme: dark)").matches);
    try {
      window.localStorage.setItem("buddyclass-theme-mode", next);
      window.localStorage.removeItem("buddyclass-theme");
    } catch {}
  }

  async function enablePush() {
    if (pushBusy) return;
    setPushBusy(true);
    setPushStatus("");
    try {
      await enableDevicePushNotifications(userId);
      setPushStatus(t("Notificações ativadas neste aparelho."));
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "";
      setPushStatus(/vapid|public key|chave pública/i.test(message)
        ? t("As notificações push ainda não foram configuradas neste ambiente. As notificações dentro do aplicativo continuam funcionando.")
        : message || t("Não foi possível ativar as notificações neste aparelho. Verifique as permissões do navegador."));
    } finally { setPushBusy(false); }
  }

  const settingsCards = (
    <>
      <SettingsCard icon="fa-language" title={t("Idioma e tradução")} description={t("Idioma da interface do aplicativo.")} className="app-settings-card--language">
        <p>{t("Escolha o idioma dos menus, configurações e telas do Buddy Class.")}</p>
        <div className="app-settings-theme-options app-settings-language-options" role="group" aria-label={t("Idioma")}>
          <button type="button" aria-pressed={language === "pt-BR"} onClick={() => setLanguage("pt-BR")}>Português (Brasil)</button>
          <button type="button" aria-pressed={language === "en"} onClick={() => setLanguage("en")}>English</button>
        </div>
      </SettingsCard>
      <SettingsCard icon="fa-palette" title={t("Aparência")} description={t("Tema do aplicativo neste dispositivo.")}>
        <p>{t("Escolha entre acompanhar o iPhone, manter o modo claro ou forçar o modo escuro.")}</p>
        <div className="app-settings-theme-options" role="group" aria-label={t("Tema do aplicativo")}>
          <button type="button" aria-pressed={theme === "system"} onClick={() => selectTheme("system")}><i className="fa-solid fa-circle-half-stroke" aria-hidden="true"/> {t("Sistema")}</button>
          <button type="button" aria-pressed={theme === "light"} onClick={() => selectTheme("light")}><i className="fa-regular fa-sun" aria-hidden="true"/> {t("Claro")}</button>
          <button type="button" aria-pressed={theme === "dark"} onClick={() => selectTheme("dark")}><i className="fa-regular fa-moon" aria-hidden="true"/> {t("Escuro")}</button>
        </div>
      </SettingsCard>
      <SettingsCard icon="fa-fingerprint" title={t("Segurança e acesso")} description={t("Passkeys, biometria e aparelhos autorizados.")}><PasskeyManager /></SettingsCard>
      <SettingsCard icon="fa-calendar-days" title={t("Agenda externa")} description={t("Google Agenda e Apple Calendar.")}><CalendarSubscriptionSettings userId={userId} /></SettingsCard>
      <SettingsCard icon="fa-bell" title={t("Notificações")} description={t("Alertas enviados para este aparelho.")}>
        <p>{t("Ative alertas neste aparelho para receber avisos mesmo quando o Buddy Class estiver fechado. A caixa de entrada do aplicativo funciona independentemente dessa permissão.")}</p>
        <button type="button" className="ui-button ui-button--secondary" onClick={() => void enablePush()} disabled={pushBusy}>
          <i className={"fa-solid " + (pushBusy ? "fa-circle-notch fa-spin" : "fa-bell")} aria-hidden="true"/>{pushBusy ? t("Ativando...") : t("Ativar neste aparelho")}
        </button>
        {pushStatus ? <small className="app-settings-push-status" role="status">{pushStatus}</small> : null}
      </SettingsCard>
      <SettingsCard icon="fa-circle-info" title={t("Sistema e versão")} description={t("Versão instalada e atualização do Buddy Class.")} className="app-settings-card--system"><SystemPage /></SettingsCard>
    </>
  );

  const signOutButton = showSignOut
    ? <AppSettingsSignOut onSignOut={() => { setOpen(false); onSignOut(); }} />
    : null;

  if (placement === "inline" && !showInlineHeading) {
    return (
      <section className="more-page__settings" aria-label={t("Preferências da conta")}>
        {settingsCards}
        {signOutButton}
      </section>
    );
  }

  if (placement === "inline") {
    return (
      <section className="app-settings-inline" aria-label={t("Configurações")}>
        <header className="app-settings-inline__heading">
          <span className="section-heading__eyebrow">{t("PREFERÊNCIAS DA CONTA")}</span>
          <h2>{t("Configurações")}</h2>
          <p>{t("Abra somente a seção que deseja alterar.")}</p>
        </header>
        <div className="app-settings-body">{settingsCards}</div>
        {signOutButton}
      </section>
    );
  }

  return <>
    <button type="button" className="icon-button app-settings-trigger" aria-label={t("Configurações")} aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <i className="fa-solid fa-gear" aria-hidden="true"/>
    </button>
    {open ? <Modal title={t("Configurações")} description={t("Abra somente a seção que deseja alterar.")} eyebrow={t("SUA CONTA")} icon="fa-gear" className="app-settings-modal" onClose={() => setOpen(false)} footer={signOutButton}>
      <div className="app-settings-body">{settingsCards}</div>
    </Modal> : null}
  </>;
}

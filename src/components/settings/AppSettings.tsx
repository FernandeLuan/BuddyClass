import { useEffect, useState } from "react";
import { enableDevicePushNotifications } from "../../features/notifications/push";
import { useFeedback } from "../feedback/FeedbackProvider";
import { Modal } from "../ui/Modal";
import { PasskeyManager } from "../auth/PasskeyManager";
import { SystemPage } from "../../platform/mobile/screens/admin/SystemPage";
import { CalendarSubscriptionSettings } from "../calendar/CalendarSubscriptionSettings";

type AppSettingsProps = { userId: string; onSignOut: () => void };

type ThemeMode = "light" | "dark";

export function AppSettings({ userId, onSignOut }: AppSettingsProps) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatus, setPushStatus] = useState("");
  const { confirm } = useFeedback();

  useEffect(() => {
    let next: ThemeMode = "light";
    try {
      next = window.localStorage.getItem("buddyclass-theme") === "dark" ? "dark" : "light";
    } catch {
      // Use the default theme when persistent storage is unavailable.
    }
    document.documentElement.dataset.theme = next;
    setTheme(next);
  }, []);

  function selectTheme(next: ThemeMode) {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem("buddyclass-theme", next);
    } catch {
      // The preference remains active for this session.
    }
  }

  async function enablePush() {
    if (pushBusy) return;
    setPushBusy(true);
    setPushStatus("");
    try {
      await enableDevicePushNotifications(userId);
      setPushStatus("Notificações ativadas neste aparelho.");
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "";
      setPushStatus(
        /vapid|public key|chave pública/i.test(message)
          ? "As notificações push ainda não foram configuradas neste ambiente. As notificações dentro do aplicativo continuam funcionando."
          : message || "Não foi possível ativar as notificações neste aparelho. Verifique as permissões do navegador.",
      );
    } finally {
      setPushBusy(false);
    }
  }

  async function requestSignOut() {
    const accepted = await confirm({
      title: "Sair do Buddy Class?",
      description: "Sua sessão será encerrada neste dispositivo. Você poderá entrar novamente com sua conta.",
      confirmLabel: "Sair da conta",
      tone: "danger",
      icon: "fa-arrow-right-from-bracket",
    });
    if (accepted) {
      setOpen(false);
      onSignOut();
    }
  }

  return (
    <>
      <button
        type="button"
        className="icon-button app-settings-trigger"
        aria-label="Abrir configurações"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <i className="fa-solid fa-gear" aria-hidden="true" />
      </button>
      {open ? (
        <Modal
          title="Configurações"
          description="Preferências, segurança, notificações e informações do aplicativo."
          eyebrow="SUA CONTA"
          icon="fa-gear"
          className="app-settings-modal"
          onClose={() => setOpen(false)}
        >
          <div className="app-settings-body">
            <section className="app-settings-section">
              <h3>Aparência</h3>
              <p>Escolha como o Buddy Class será exibido neste dispositivo.</p>
              <div className="app-settings-theme-options" role="group" aria-label="Tema do aplicativo">
                <button type="button" aria-pressed={theme === "light"} onClick={() => selectTheme("light")}>
                  <i className="fa-regular fa-sun" aria-hidden="true" /> Claro
                </button>
                <button type="button" aria-pressed={theme === "dark"} onClick={() => selectTheme("dark")}>
                  <i className="fa-regular fa-moon" aria-hidden="true" /> Escuro
                </button>
              </div>
            </section>

            <section className="app-settings-section">
              <h3>Segurança e acesso</h3>
              <p>Gerencie as chaves de acesso e a autenticação deste dispositivo.</p>
              <PasskeyManager />
            </section>

            <section className="app-settings-section">
              <h3>Agenda externa</h3>
              <CalendarSubscriptionSettings userId={userId} />
            </section>

            <section className="app-settings-section">
              <h3>Notificações no dispositivo</h3>
              <p>Ative alertas neste aparelho para receber avisos mesmo quando o Buddy Class estiver fechado. A caixa de entrada do aplicativo continua funcionando independentemente dessa permissão.</p>
              <button type="button" className="ui-button ui-button--secondary" onClick={() => void enablePush()} disabled={pushBusy}>
                <i className={"fa-solid " + (pushBusy ? "fa-circle-notch fa-spin" : "fa-bell")} aria-hidden="true" />
                {pushBusy ? "Ativando..." : "Ativar neste aparelho"}
              </button>
              {pushStatus ? <small className="app-settings-push-status" role="status">{pushStatus}</small> : null}
            </section>

            <details className="app-settings-section app-settings-system">
              <summary><strong>Sistema e versão</strong><i className="fa-solid fa-chevron-down" aria-hidden="true" /></summary>
              <SystemPage />
            </details>

            <button type="button" className="app-settings-signout" onClick={() => void requestSignOut()}>
              <i className="fa-solid fa-arrow-right-from-bracket" aria-hidden="true" />
              Sair da conta
            </button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}

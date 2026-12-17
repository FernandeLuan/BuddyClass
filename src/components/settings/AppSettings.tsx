import { useEffect, useState, type ReactNode } from "react";
import { enableDevicePushNotifications } from "../../features/notifications/push";
import { useFeedback } from "../feedback/FeedbackProvider";
import { Modal } from "../ui/Modal";
import { PasskeyManager } from "../auth/PasskeyManager";
import { SystemPage } from "../../platform/mobile/screens/admin/SystemPage";
import { CalendarSubscriptionSettings } from "../calendar/CalendarSubscriptionSettings";

type AppSettingsProps = {
  userId: string;
  onSignOut: () => void;
  placement?: "header" | "inline";
  showInlineHeading?: boolean;
  showSignOut?: boolean;
};

type AppSettingsSignOutProps = { onSignOut: () => void };

export function AppSettingsSignOut({ onSignOut }: AppSettingsSignOutProps) {

  const settingsCards = (
    <>
      <SettingsCard icon="fa-palette" title="Aparência" description="Tema do aplicativo neste dispositivo.">
        <p>Escolha entre acompanhar o iPhone, manter o modo claro ou forçar o modo escuro.</p>
        <div className="app-settings-theme-options" role="group" aria-label="Tema do aplicativo">
          <button type="button" aria-pressed={theme === "system"} onClick={() => selectTheme("system")}><i className="fa-solid fa-circle-half-stroke" aria-hidden="true"/> Sistema</button>
          <button type="button" aria-pressed={theme === "light"} onClick={() => selectTheme("light")}><i className="fa-regular fa-sun" aria-hidden="true"/> Claro</button>
          <button type="button" aria-pressed={theme === "dark"} onClick={() => selectTheme("dark")}><i className="fa-regular fa-moon" aria-hidden="true"/> Escuro</button>
        </div>
      </SettingsCard>
      <SettingsCard icon="fa-fingerprint" title="Segurança e acesso" description="Passkeys, biometria e aparelhos autorizados."><PasskeyManager /></SettingsCard>
      <SettingsCard icon="fa-calendar-days" title="Agenda externa" description="Google Agenda e Apple Calendar."><CalendarSubscriptionSettings userId={userId} /></SettingsCard>
      <SettingsCard icon="fa-bell" title="Notificações" description="Alertas enviados para este aparelho.">
        <p>Ative alertas neste aparelho para receber avisos mesmo quando o Buddy Class estiver fechado. A caixa de entrada do aplicativo funciona independentemente dessa permissão.</p>
        <button type="button" className="ui-button ui-button--secondary" onClick={() => void enablePush()} disabled={pushBusy}>
          <i className={"fa-solid " + (pushBusy ? "fa-circle-notch fa-spin" : "fa-bell")} aria-hidden="true"/>{pushBusy ? "Ativando..." : "Ativar neste aparelho"}
        </button>
        {pushStatus ? <small className="app-settings-push-status" role="status">{pushStatus}</small> : null}
      </SettingsCard>
      <SettingsCard icon="fa-circle-info" title="Sistema e versão" description="Versão instalada e atualização do Buddy Class." className="app-settings-card--system"><SystemPage /></SettingsCard>
    </>
  );

  const signOutButton = showSignOut
    ? <AppSettingsSignOut onSignOut={() => { setOpen(false); onSignOut(); }} />
    : null;

  if (placement === "inline" && !showInlineHeading) {
    return (
      <section className="more-page__settings" aria-label="Preferências da conta">
        {settingsCards}
      </section>
    );
  }

  if (placement === "inline") {
    return (
      <section className="app-settings-inline" aria-label="Configurações da conta">
        <header className="app-settings-inline__heading">
          <span className="section-heading__eyebrow">PREFERÊNCIAS DA CONTA</span>
          <h2>Configurações</h2>
          <p>Abra somente a seção que deseja alterar.</p>
        </header>
        <div className="app-settings-body">{settingsCards}</div>
        {signOutButton}
      </section>
    );
  }

  return <>
    <button type="button" className="icon-button app-settings-trigger" aria-label="Abrir configurações" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <i className="fa-solid fa-gear" aria-hidden="true"/>
    </button>
    {open ? <Modal title="Configurações" description="Abra somente a seção que deseja consultar ou alterar." eyebrow="SUA CONTA" icon="fa-gear" className="app-settings-modal" onClose={() => setOpen(false)} footer={signOutButton}>
      <div className="app-settings-body">{settingsCards}</div>
    </Modal> : null}
  </>;
}

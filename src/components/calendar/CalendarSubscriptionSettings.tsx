import { useEffect, useState } from "react";
import { createCalendarFeedToken, revokeCalendarFeedToken } from "../../features/calendar/subscriptions";

type CalendarSubscriptionSettingsProps = { userId: string };

type StoredFeed = { id: string; url: string };

function storageKey(userId: string) {
  return "buddyclass-calendar-feed:" + userId;
}

function readStoredFeed(userId: string): StoredFeed | null {
  try {
    const value = window.localStorage.getItem(storageKey(userId));
    if (!value) return null;
    const parsed = JSON.parse(value) as Partial<StoredFeed>;
    if (typeof parsed.id !== "string" || typeof parsed.url !== "string") return null;
    if (!parsed.url.startsWith("https://")) return null;
    return { id: parsed.id, url: parsed.url };
  } catch {
    return null;
  }
}

export function CalendarSubscriptionSettings({ userId }: CalendarSubscriptionSettingsProps) {
  const [feed, setFeed] = useState<StoredFeed | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    setFeed(readStoredFeed(userId));
  }, [userId]);

  async function generateFeed() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const next = await createCalendarFeedToken();
      window.localStorage.setItem(storageKey(userId), JSON.stringify(next));
      setFeed(next);
      setMessage("Link criado. Use a assinatura abaixo para manter a agenda externa atualizada.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Não foi possível criar o link de calendário.");
    } finally {
      setBusy(false);
    }
  }

  async function revokeFeed() {
    if (!feed || busy) return;
    setBusy(true);
    setMessage("");
    try {
      await revokeCalendarFeedToken(feed.id);
      window.localStorage.removeItem(storageKey(userId));
      setFeed(null);
      setMessage("Assinatura revogada. Google Agenda e Apple Calendar deixarão de receber atualizações deste link.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Não foi possível revogar o link.");
    } finally {
      setBusy(false);
    }
  }

  async function copyFeed() {
    if (!feed) return;
    try {
      await navigator.clipboard.writeText(feed.url);
      setMessage("Link copiado.");
    } catch {
      setMessage("Não foi possível copiar automaticamente. Use o campo do link para copiá-lo manualmente.");
    }
  }

  const googleUrl = feed
    ? "https://calendar.google.com/calendar/u/0/r/settings/addbyurl?cid=" + encodeURIComponent(feed.url)
    : "";
  const appleUrl = feed ? feed.url.replace(/^https?:\/\//, "webcal://") : "";

  return (
    <div className="calendar-subscription-settings">
      <p>Assine sua agenda para receber novas aulas, reagendamentos e cancelamentos no calendário externo. O link é privado e pode ser revogado quando quiser.</p>
      {feed ? (
        <>
          <div className="calendar-subscription-settings__link-group">
            <label className="calendar-subscription-settings__link-label" htmlFor="calendar-feed-url">Link da agenda</label>
            <div className="calendar-subscription-settings__link-row">
              <input
                id="calendar-feed-url"
                className="calendar-subscription-settings__link-input"
                type="url"
                readOnly
                value={feed.url}
                aria-label="Link privado da agenda"
                onFocus={event=>event.currentTarget.select()}
              />
              <button
                type="button"
                className="calendar-subscription-settings__copy"
                onClick={() => void copyFeed()}
                aria-label="Copiar link da agenda"
                title="Copiar link"
              >
                <i className="fa-regular fa-copy" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="calendar-subscription-settings__actions">
            <a href={googleUrl} target="_blank" rel="noopener noreferrer"><i className="fa-brands fa-google" aria-hidden="true"/> Google</a>
            <a href={appleUrl}><i className="fa-brands fa-apple" aria-hidden="true"/> Apple</a>
          </div>
          <button type="button" className="calendar-subscription-settings__revoke" disabled={busy} onClick={()=>void revokeFeed()}>
            {busy ? "Processando..." : "Revogar link de assinatura"}
          </button>
        </>
      ) : (
        <button type="button" className="ui-button ui-button--secondary" disabled={busy} onClick={()=>void generateFeed()}>
          <i className={"fa-solid " + (busy ? "fa-circle-notch fa-spin" : "fa-calendar-plus")} aria-hidden="true"/>
          {busy ? "Gerando link..." : "Gerar link de assinatura"}
        </button>
      )}
      {message ? <small className="calendar-subscription-settings__message" role="status">{message}</small> : null}
      <small className="calendar-subscription-settings__note">O link dá acesso somente à agenda da conta que o gerou. Não o compartilhe publicamente. Regerar um link invalida o anterior.</small>
    </div>
  );
}

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { enableDevicePushNotifications } from "../../features/notifications/push";
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeToNotifications,
  type NotificationRow,
} from "../../features/notifications/data";

type NotificationCenterProps = { userId: string; onSelect?: (notification: NotificationRow) => void };

export function NotificationCenter({ userId, onSelect }: NotificationCenterProps) {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatus, setPushStatus] = useState("");
  const [realtimeStatus, setRealtimeStatus] = useState("Conectando às notificações...");
  const activeUserIdRef = useRef(userId);
  const titleId = useId();
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const loadingRequestRef = useRef<{ userId: string; promise: Promise<void> } | null>(null);
  const unread = items.filter((item) => !item.is_read).length;

  async function load() {
    const requestedUserId = userId;
    if (!requestedUserId) return;
    const pendingRequest = loadingRequestRef.current;
    if (pendingRequest?.userId === requestedUserId) return pendingRequest.promise;

    const request = (async () => {
      if (activeUserIdRef.current === requestedUserId) {
        setLoading(true);
        setLoadError("");
      }
      try {
        const fetched = await getNotifications(requestedUserId);
        if (activeUserIdRef.current !== requestedUserId) return;
        setItems((current) => {
          const byId = new Map<string, NotificationRow>(fetched.map((item) => [item.id, item] as const));
          for (const item of current) {
            const previous = byId.get(item.id);
            byId.set(item.id, previous
              ? { ...previous, is_read: previous.is_read || item.is_read }
              : item);
          }
          return [...byId.values()]
            .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
            .slice(0, 20);
        });
      } catch {
        if (activeUserIdRef.current === requestedUserId) {
          setLoadError("Não foi possível carregar as notificações.");
        }
      } finally {
        if (activeUserIdRef.current === requestedUserId) setLoading(false);
      }
    })();

    loadingRequestRef.current = { userId: requestedUserId, promise: request };
    try {
      await request;
    } finally {
      if (loadingRequestRef.current?.promise === request) loadingRequestRef.current = null;
    }
  }

  useEffect(() => {
    activeUserIdRef.current = userId;
    loadingRequestRef.current = null;
    setItems([]);
    setLoadError("");
    setRealtimeStatus("Conectando às notificações...");
    if (!userId) return;

    let active = true;
    void load();
    const unsubscribe = subscribeToNotifications(userId, (inserted) => {
      if (!active || activeUserIdRef.current !== userId) return;
      setItems((current) => [
        inserted,
        ...current.filter((item) => item.id !== inserted.id),
      ].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 20));
      setLoadError("");
    }, (status) => {
      if (!active || activeUserIdRef.current !== userId) return;
      if (status === "SUBSCRIBED") {
        setRealtimeStatus("Atualizações em tempo real conectadas.");
        void load();
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        setRealtimeStatus("Conexão ao vivo instável. A lista será atualizada automaticamente.");
        void load();
      }
    });
    const onFocus = () => { void load(); };
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void load();
    };
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 30_000);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      active = false;
      window.clearInterval(poll);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      unsubscribe();
    };
  }, [userId]);

  useEffect(() => {
    if (!open) return;
    void load();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => closeRef.current?.focus());

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        window.requestAnimationFrame(() => triggerRef.current?.focus());
        return;
      }
      if (event.key !== "Tab") return;
      const panel = document.getElementById(panelId);
      if (!panel) return;
      const focusable = Array.from(panel.querySelectorAll<HTMLElement>(
        "button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex='-1'])",
      )).filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) {
        event.preventDefault();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, panelId]);

  async function markRead(item: NotificationRow) {
    if (!userId || item.is_read) return;
    try {
      await markNotificationRead(item.id, userId);
      setItems((old) => old.map((notification) =>
        notification.id === item.id ? { ...notification, is_read: true } : notification,
      ));
    } catch {
      setLoadError("Não foi possível atualizar esta notificação.");
    }
  }

  async function selectNotification(item: NotificationRow) {
    await markRead(item);
    onSelect?.(item);
    setOpen(false);
    triggerRef.current?.focus();
  }

  async function markAllRead() {
    if (!userId || markingAll || unread === 0) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead(userId);
      setItems((old) => old.map((item) => ({ ...item, is_read: true })));
    } catch {
      setLoadError("Não foi possível marcar todas como lidas.");
    } finally {
      setMarkingAll(false);
    }
  }

  async function activateDevicePush() {
    if (pushBusy) return;
    setPushBusy(true);
    setPushStatus("");
    try {
      await enableDevicePushNotifications(userId);
      setPushStatus("Notificações do dispositivo ativadas. Este aparelho poderá receber alertas mesmo com o Buddy Class fechado.");
    } catch (cause) {
      setPushStatus(cause instanceof Error ? cause.message : "Não foi possível ativar as notificações neste aparelho.");
    } finally {
      setPushBusy(false);
    }
  }

  function closePanel() {
    setOpen(false);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  }

  return (
    <div className="notification-center">
      <button
        ref={triggerRef}
        type="button"
        className="icon-button notification-trigger"
        aria-label={unread ? "Notificações, " + unread + " não lidas" : "Notificações"}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <i className="fa-regular fa-bell" aria-hidden="true" />
        {unread > 0 ? <span className="notification-count">{unread > 99 ? "99+" : unread}</span> : null}
      </button>

      {open && typeof document !== "undefined" ? createPortal(
        <>
          <button type="button" className="notification-backdrop" aria-label="Fechar notificações" onClick={closePanel} />
          <section id={panelId} className="notification-popover" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
            <div className="notification-popover__heading">
              <div>
                <strong id={titleId}>Notificações</strong>
                <small>{unread ? unread + " não lida(s)" : "Tudo em dia"}</small>
                <small className="notification-realtime-status" role="status">{realtimeStatus}</small>
              </div>
              <div className="notification-popover__actions">
                {unread > 0 ? (
                  <button type="button" onClick={() => void markAllRead()} disabled={markingAll}>
                    {markingAll ? "Atualizando..." : "Marcar todas como lidas"}
                  </button>
                ) : null}
                <button ref={closeRef} type="button" className="notification-popover__close" onClick={closePanel} aria-label="Fechar notificações">
                  <i className="fa-solid fa-xmark" />
                </button>
              </div>
            </div>
            <div className="notification-popover__content">
              {loading && !items.length ? <p className="notification-empty">Carregando notificações...</p> :
                loadError ? <p className="notification-empty" role="alert">{loadError}</p> :
                !items.length ? <p className="notification-empty">Você não tem notificações.</p> : (
                  <div className="notification-list">
                    {items.map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        className={item.is_read ? "notification-item" : "notification-item is-unread"}
                        onClick={() => void selectNotification(item)}
                      >
                        <span className="notification-item__dot" aria-hidden="true" />
                        <span className="notification-item__copy">
                          <strong>{item.title}</strong>
                          <small>{item.body}</small>
                          <time>{new Date(item.created_at).toLocaleString("pt-BR")}</time>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
            </div>
            <div className="notification-push-settings">
              <strong>Notificações fora do aplicativo</strong>
              <p>Permita que este aparelho receba avisos do Buddy Class mesmo quando o app estiver fechado.</p>
              <button type="button" className="notification-refresh" onClick={() => void activateDevicePush()} disabled={pushBusy}>
                {pushBusy ? "Ativando..." : "Ativar neste aparelho"}
              </button>
              {pushStatus ? <small role="status">{pushStatus}</small> : null}
            </div>
            <button type="button" className="notification-refresh" onClick={() => void load()} disabled={loading}>
              {loading ? "Atualizando..." : "Atualizar notificações"}
            </button>
          </section>
        </>,
        document.body,
      ) : null}
    </div>
  );
}

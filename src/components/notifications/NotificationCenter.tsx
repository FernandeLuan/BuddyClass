import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLanguage } from "../../i18n/LanguageProvider";
import { invalidateCachedQueries } from "../../lib/queryCache";
import {
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeToNotifications,
  type NotificationRow,
} from "../../features/notifications/data";

type NotificationCenterProps = { userId: string; onSelect?: (notification: NotificationRow) => void };

export function NotificationCenter({ userId, onSelect }: NotificationCenterProps) {
  const { t } = useLanguage();
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [loadError, setLoadError] = useState("");
  const hasConnectedRealtimeRef = useRef(false);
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
            .slice(0, 5);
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
    hasConnectedRealtimeRef.current = false;
    if (!userId) return;

    let active = true;
    void load();
    const unsubscribe = subscribeToNotifications(
      userId,
      (inserted) => {
        if (!active || activeUserIdRef.current !== userId) return;
        setItems((current) => [
          inserted,
          ...current.filter((item) => item.id !== inserted.id),
        ].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 5));
        setLoadError("");
        if(inserted.notification_type==="activity_feedback"){
          invalidateCachedQueries("student:unread-activity-feedback:"+userId);
        }
      },
      (updated) => {
        if (!active || activeUserIdRef.current !== userId) return;
        setItems((current) => current.map((item) =>
          item.id === updated.id ? { ...item, ...updated } : item,
        ));
        if(updated.notification_type==="activity_feedback"){
          invalidateCachedQueries("student:unread-activity-feedback:"+userId);
        }
      },
      (status) => {
        if (!active || activeUserIdRef.current !== userId) return;
        if (status === "SUBSCRIBED") {
          void load();
        }
      },
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [userId]);

  useEffect(() => {
    if (!open) return;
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
      if(item.notification_type==="activity_feedback"){
        invalidateCachedQueries("student:unread-activity-feedback:"+userId);
      }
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
      invalidateCachedQueries("student:unread-activity-feedback:"+userId);
    } catch {
      setLoadError("Não foi possível marcar todas como lidas.");
    } finally {
      setMarkingAll(false);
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
        aria-label={t("Notificações") + (unread ? ", " + unread + " " + t("não lidas") : "")}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        {unread > 0 ? <span className="notification-count">{unread > 5 ? "5+" : unread}</span> : null}
        <i className="fa-regular fa-bell" aria-hidden="true" />
      </button>

      {open && typeof document !== "undefined" ? createPortal(
        <>
          <button type="button" className="notification-backdrop" aria-label={t("Fechar notificações")} onClick={closePanel} />
          <section id={panelId} className="notification-popover" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
            <div className="notification-popover__heading">
              <div>
                <strong id={titleId}>Notificações</strong>
                <small>{unread ? unread + " não lida(s)" : "Tudo em dia"}</small>
              </div>
              <div className="notification-popover__actions">
                {unread > 0 ? (
                  <button
                    type="button"
                    className="notification-popover__mark-all"
                    onClick={() => void markAllRead()}
                    disabled={markingAll}
                    aria-label={t(markingAll ? "Marcando notificações como lidas" : "Marcar todas como lidas")}
                    title={t("Marcar todas como lidas")}
                  >
                    <i className={markingAll ? "fa-solid fa-circle-notch fa-spin" : "fa-solid fa-check"} aria-hidden="true" />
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
          </section>
        </>,
        document.body,
      ) : null}
    </div>
  );
}

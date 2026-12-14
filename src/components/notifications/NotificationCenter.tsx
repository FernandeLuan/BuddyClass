import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { supabase } from "../../lib/supabase";

export type NotificationRow = {
  id: string;
  title: string;
  body: string;
  notification_type: string;
  related_entity_type: string | null;
  related_entity_id: string | null;
  is_read: boolean;
  created_at: string;
};
type NotificationCenterProps = { userId: string; onSelect?: (notification: NotificationRow) => void };

export function NotificationCenter({ userId, onSelect }: NotificationCenterProps) {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);
  const [loadError, setLoadError] = useState("");
  const titleId = useId();
  const panelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const loadingRequestRef = useRef<Promise<void> | null>(null);
  const unread = items.filter((item) => !item.is_read).length;

  async function load() {
    if (!supabase || !userId) return;
    if (loadingRequestRef.current) return loadingRequestRef.current;

    const request = (async () => {
      setLoading(true);
      setLoadError("");
      try {
        const { data, error } = await supabase.from("notifications")
          .select("id,title,body,notification_type,related_entity_type,related_entity_id,is_read,created_at")
          .eq("recipient_id", userId)
          .order("created_at", { ascending: false })
          .limit(20);
        if (error) throw error;
        const fetched = (data ?? []) as NotificationRow[];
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
        setLoadError("Não foi possível carregar as notificações.");
      } finally {
        setLoading(false);
      }
    })();

    loadingRequestRef.current = request;
    try {
      await request;
    } finally {
      if (loadingRequestRef.current === request) loadingRequestRef.current = null;
    }
  }

  useEffect(() => {
    if (!supabase || !userId) return;
    void load();
    const channel = supabase.channel("notifications:" + userId)
      .on("postgres_changes", {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: "recipient_id=eq." + userId,
      }, (payload) => {
        const inserted = payload.new as NotificationRow;
        if (!inserted?.id) return;
        setItems((current) => [
          inserted,
          ...current.filter((item) => item.id !== inserted.id),
        ].slice(0, 20));
      })
      .subscribe();
    const onFocus = () => { void load(); };
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      void supabase?.removeChannel(channel);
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
    if (!supabase || !userId || item.is_read) return;
    const { error } = await supabase.from("notifications")
      .update({ is_read: true })
      .eq("id", item.id)
      .eq("recipient_id", userId);
    if (error) {
      setLoadError("Não foi possível atualizar esta notificação.");
      return;
    }
    setItems((old) => old.map((notification) =>
      notification.id === item.id ? { ...notification, is_read: true } : notification,
    ));
  }

  async function selectNotification(item: NotificationRow) {
    await markRead(item);
    onSelect?.(item);
    setOpen(false);
    triggerRef.current?.focus();
  }

  async function markAllRead() {
    if (!supabase || !userId || markingAll || unread === 0) return;
    setMarkingAll(true);
    try {
      const { error } = await supabase.from("notifications")
        .update({ is_read: true })
        .eq("recipient_id", userId)
        .eq("is_read", false);
      if (error) throw error;
      setItems((old) => old.map((item) => ({ ...item, is_read: true })));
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

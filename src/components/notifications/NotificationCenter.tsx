import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";

type NotificationRow = { id: string; title: string; body: string; notification_type: string; is_read: boolean; created_at: string };

export function NotificationCenter() {
  const [items, setItems] = useState<NotificationRow[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const unread = items.filter(item => !item.is_read).length;

  async function load() {
    if (!supabase) return;
    setLoading(true);
    const { data } = await supabase.from("notifications")
      .select("id,title,body,notification_type,is_read,created_at")
      .order("created_at", { ascending: false }).limit(20);
    if (data) setItems(data as NotificationRow[]);
    setLoading(false);
  }
  useEffect(() => {
    void load();
    if (!supabase) return;
    const channel = supabase.channel("my-notifications")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, () => { void load(); })
      .subscribe();
    return () => { void supabase?.removeChannel(channel); };
  }, []);

  async function markRead(item: NotificationRow) {
    if (!supabase || item.is_read) return;
    const { error } = await supabase.from("notifications").update({ is_read: true }).eq("id", item.id);
    if (!error) setItems(old => old.map(n => n.id === item.id ? { ...n, is_read: true } : n));
  }
  async function markAllRead() {
    if (!supabase) return;
    const { error } = await supabase.from("notifications").update({ is_read: true }).eq("is_read", false);
    if (!error) setItems(old => old.map(n => ({ ...n, is_read: true })));
  }

  return <div className="notification-center">
    <button type="button" className="icon-button notification-trigger" aria-label={unread ? `Notificações, ${unread} não lidas` : "Notificações"} aria-expanded={open} onClick={()=>setOpen(v=>!v)}>
      <i className="fa-regular fa-bell"/>{unread > 0 ? <span className="notification-count">{unread > 99 ? "99+" : unread}</span> : null}
    </button>
    {open ? <section className="notification-popover" aria-label="Notificações">
      <div className="notification-popover__heading"><strong>Notificações</strong>{unread > 0 ? <button type="button" onClick={markAllRead}>Marcar todas como lidas</button> : null}</div>
      {loading && !items.length ? <p className="notification-empty">Carregando...</p> :
        !items.length ? <p className="notification-empty">Você não tem notificações.</p> :
        <div className="notification-list">{items.map(item=><button type="button" key={item.id} className={item.is_read ? "notification-item" : "notification-item is-unread"} onClick={()=>void markRead(item)}>
          <span className="notification-item__dot"/><span><strong>{item.title}</strong><small>{item.body}</small><time>{new Date(item.created_at).toLocaleString("pt-BR")}</time></span>
        </button>)}</div>}
      <button type="button" className="notification-refresh" onClick={()=>void load()}>Atualizar</button>
    </section> : null}
  </div>;
}

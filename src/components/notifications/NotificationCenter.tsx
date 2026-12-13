import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";

export type NotificationRow = { id:string; title:string; body:string; notification_type:string; related_entity_type:string|null; related_entity_id:string|null; is_read:boolean; created_at:string };
type NotificationCenterProps = { onSelect?: (notification: NotificationRow) => void };

export function NotificationCenter({onSelect}: NotificationCenterProps){
  const [items,setItems]=useState<NotificationRow[]>([]);
  const [userId,setUserId]=useState<string|null>(null);
  const [open,setOpen]=useState(false);
  const [loading,setLoading]=useState(false);
  const [loadError,setLoadError]=useState("");
  const unread=items.filter(item=>!item.is_read).length;

  useEffect(()=>{
    if(!supabase)return;
    let active=true;
    void supabase.auth.getUser().then(({data,error})=>{
      if(active&&!error)setUserId(data.user?.id??null);
    });
    return ()=>{active=false};
  },[]);

  async function load(){
    if(!supabase||!userId)return;
    setLoading(true);setLoadError("");
    try{
      const {data,error}=await supabase.from("notifications")
        .select("id,title,body,notification_type,related_entity_type,related_entity_id,is_read,created_at")
        .eq("recipient_id",userId)
        .order("created_at",{ascending:false}).limit(20);
      if(error)throw error;
      setItems((data??[]) as NotificationRow[]);
    }catch{setLoadError("Não foi possível carregar as notificações.")}finally{setLoading(false)}
  }

  useEffect(()=>{
    if(!supabase||!userId)return;
    void load();
    const channel=supabase.channel("notifications:"+userId)
      .on("postgres_changes",{event:"INSERT",schema:"public",table:"notifications",filter:"recipient_id=eq."+userId},()=>{void load()})
      .subscribe();
    const onFocus=()=>{void load()};
    window.addEventListener("focus",onFocus);
    return ()=>{window.removeEventListener("focus",onFocus);void supabase?.removeChannel(channel)};
  },[userId]);

  async function markRead(item:NotificationRow){
    if(!supabase||!userId||item.is_read)return;
    const {error}=await supabase.from("notifications").update({is_read:true}).eq("id",item.id).eq("recipient_id",userId);
    if(!error)setItems(old=>old.map(n=>n.id===item.id?{...n,is_read:true}:n));
  }
  async function selectNotification(item: NotificationRow) {
    await markRead(item);
    onSelect?.(item);
    setOpen(false);
  }

  async function markAllRead(){
    if(!supabase||!userId)return;
    const {error}=await supabase.from("notifications").update({is_read:true}).eq("recipient_id",userId).eq("is_read",false);
    if(!error)setItems(old=>old.map(n=>({...n,is_read:true})));
  }

  return <div className="notification-center">
    <button type="button" className="icon-button notification-trigger" aria-label={unread?("Notificações, "+unread+" não lidas"):"Notificações"} aria-expanded={open} onClick={()=>setOpen(value=>!value)}>
      <i className="fa-regular fa-bell" aria-hidden="true"/>{unread>0?<span className="notification-count">{unread>99?"99+":unread}</span>:null}
    </button>
    {open?<section className="notification-popover" aria-label="Notificações">
      <div className="notification-popover__heading"><strong>Notificações</strong>{unread>0?<button type="button" onClick={()=>void markAllRead()}>Marcar todas como lidas</button>:null}</div>
      {loading&&!items.length?<p className="notification-empty">Carregando...</p>:loadError?<p className="notification-empty" role="alert">{loadError}</p>:!items.length?<p className="notification-empty">Você não tem notificações.</p>:
        <div className="notification-list">{items.map(item=><button type="button" key={item.id} className={item.is_read?"notification-item":"notification-item is-unread"} onClick={()=>void selectNotification(item)}>
          <span className="notification-item__dot"/><span><strong>{item.title}</strong><small>{item.body}</small><time>{new Date(item.created_at).toLocaleString("pt-BR")}</time></span>
        </button>)}</div>}
      <button type="button" className="notification-refresh" onClick={()=>void load()}>Atualizar</button>
    </section>:null}
  </div>;
}

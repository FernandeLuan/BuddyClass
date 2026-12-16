import { supabase } from "../../lib/supabase";

function decodeApplicationServerKey(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const raw = window.atob(padded);
  const result = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) {
    result[index] = raw.charCodeAt(index);
  }
  return result;
}

export async function enableDevicePushNotifications(userId: string): Promise<void> {
  if (!supabase) throw new Error("O serviço de notificações não está configurado.");
  if (!userId) throw new Error("Não foi possível identificar a conta conectada.");
  if (!window.isSecureContext || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    throw new Error("Este navegador não oferece suporte a notificações push. Use o Buddy Class em um navegador compatível e com HTTPS.");
  }

  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const isInstalled = window.matchMedia("(display-mode: standalone)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (isIOS && !isInstalled) {
    throw new Error("No iPhone ou iPad, adicione o Buddy Class à Tela de Início e abra pelo ícone antes de ativar as notificações.");
  }

  const publicKey = import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY?.trim();
  if (!publicKey) {
    throw new Error("A chave pública VAPID ainda não foi configurada no build do Cloudflare.");
  }

  let permission = Notification.permission;
  if (permission === "default") permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("A permissão de notificações foi negada. Ative-a nos ajustes do navegador/aparelho e tente novamente.");
  }

  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: decodeApplicationServerKey(publicKey) as BufferSource,
    });
  }

  const serialized = subscription.toJSON();
  const endpoint = serialized.endpoint ?? subscription.endpoint;
  const p256dh = serialized.keys?.p256dh;
  const auth = serialized.keys?.auth;
  if (!endpoint || !p256dh || !auth) {
    throw new Error("O navegador não retornou os dados necessários para registrar as notificações.");
  }

  const { error } = await supabase.from("push_subscriptions").upsert({
    user_id: userId,
    endpoint,
    p256dh,
    auth,
    user_agent: navigator.userAgent.slice(0, 512),
    updated_at: new Date().toISOString(),
  }, { onConflict: "user_id,endpoint" });
  if (error) throw new Error("Não foi possível salvar a inscrição de notificações. Tente novamente.");
}

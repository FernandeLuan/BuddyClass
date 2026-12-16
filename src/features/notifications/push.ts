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
  const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isInstalled = window.matchMedia("(display-mode: standalone)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;

  // iOS only exposes Web Push to Home Screen web apps. Check this before
  // feature detection so Safari tabs get an actionable instruction, not a
  // misleading "browser unsupported" error.
  if (isIOS && !isInstalled) {
    throw new Error("No iPhone ou iPad, abra o menu Compartilhar no Safari, escolha “Adicionar à Tela de Início” e depois abra o Buddy Class pelo novo ícone. Notificações push não funcionam em uma aba comum do navegador.");
  }

  if (!window.isSecureContext || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    throw new Error("Este ambiente não oferece suporte a notificações push. Use o Buddy Class instalado na Tela de Início e com iOS/iPadOS 16.4 ou superior, ou um navegador com suporte a Web Push e HTTPS.");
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

  const { error } = await supabase.rpc("register_push_subscription", {
    p_endpoint: endpoint,
    p_p256dh: p256dh,
    p_auth: auth,
    p_user_agent: navigator.userAgent.slice(0, 512),
  });
  if (error) throw new Error("Não foi possível registrar este aparelho para receber notificações. Tente novamente.");
}

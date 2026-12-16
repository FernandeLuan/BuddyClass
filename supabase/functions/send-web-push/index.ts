import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

type NotificationRecord = {
  id: string;
  recipient_id: string;
  title: string;
  body: string;
};

type DatabaseWebhook = {
  type: string;
  table: string;
  schema: string;
  record: NotificationRecord;
};

function safeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const supabaseSecret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")
  ?? Deno.env.get("SUPABASE_SECRET_KEY")
  ?? "";
const webhookSecret = Deno.env.get("PUSH_WEBHOOK_SECRET") ?? "";
const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY") ?? "";
const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY") ?? "";
const vapidSubject = Deno.env.get("VAPID_SUBJECT") ?? "";

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") {
    return Response.json({ error: "method_not_allowed" }, { status: 405 });
  }
  if (
    webhookSecret.length < 32
    || !supabaseUrl
    || !supabaseSecret
    || !vapidPublicKey
    || !vapidPrivateKey
    || !vapidSubject
  ) {
    return Response.json({ error: "push_not_configured" }, { status: 503 });
  }
  if (!safeEqual(request.headers.get("x-webhook-secret") ?? "", webhookSecret)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  let payload: DatabaseWebhook;
  try {
    payload = await request.json() as DatabaseWebhook;
  } catch {
    return Response.json({ error: "invalid_json" }, { status: 400 });
  }

  if (payload.schema !== "public" || payload.table !== "notifications" || payload.type !== "INSERT"
    || !payload.record?.id || !payload.record?.recipient_id) {
    return Response.json({ error: "unsupported_webhook_payload" }, { status: 400 });
  }

  const admin = createClient(supabaseUrl, supabaseSecret, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);

  const { data: subscriptions, error: subscriptionError } = await admin
    .from("push_subscriptions")
    .select("endpoint,p256dh,auth")
    .eq("user_id", payload.record.recipient_id);

  if (subscriptionError) {
    return Response.json({ error: "subscription_lookup_failed" }, { status: 500 });
  }
  if (!subscriptions?.length) {
    return Response.json({ sent: 0, expired: 0, message: "No subscriptions for recipient." });
  }

  const message = JSON.stringify({
    title: payload.record.title || "Buddy Class",
    body: payload.record.body || "Você tem uma nova atualização.",
    tag: payload.record.id,
    url: "/",
  });
  let sent = 0;
  let expired = 0;
  let failed = 0;

  for (const subscription of subscriptions) {
    try {
      await webpush.sendNotification({
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      }, message, { TTL: 3600, urgency: "normal" });
      sent += 1;
    } catch (cause) {
      const statusCode = (cause as { statusCode?: number }).statusCode;
      if (statusCode === 404 || statusCode === 410) {
        const { error: deleteError } = await admin
          .from("push_subscriptions")
          .delete()
          .eq("user_id", payload.record.recipient_id)
          .eq("endpoint", subscription.endpoint);
        if (!deleteError) expired += 1;
      } else {
        failed += 1;
      }
    }
  }

  return Response.json({ sent, expired, failed }, { status: failed ? 207 : 200 });
});

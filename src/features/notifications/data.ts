import { supabase } from "../../lib/supabase";

export type NotificationRow = {
  id: string; title: string; body: string; notification_type: string;
  related_entity_type: string | null; related_entity_id: string | null;
  is_read: boolean; created_at: string;
};

function requireSupabase() {
  if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
  return supabase;
}


/** Number of teacher feedback notifications that the student has not opened yet. */
export async function getUnreadActivityFeedbackCount(userId: string): Promise<number> {
  if (!userId) return 0;
  const { count, error } = await requireSupabase().from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", userId)
    .eq("notification_type", "activity_feedback")
    .eq("related_entity_type", "evaluation_attempt")
    .eq("is_read", false);
  if (error) throw error;
  return count ?? 0;
}

/** Mark the feedback notifications for evaluations the student has opened as read. */
export async function markActivityFeedbackNotificationsRead(
  evaluationIds: readonly string[],
  userId: string,
): Promise<void> {
  const ids = [...new Set(evaluationIds.filter(Boolean))];
  if (!userId || !ids.length) return;
  const { error } = await requireSupabase().from("notifications")
    .update({ is_read: true })
    .eq("recipient_id", userId)
    .eq("notification_type", "activity_feedback")
    .eq("related_entity_type", "evaluation_attempt")
    .eq("is_read", false)
    .in("related_entity_id", ids);
  if (error) throw error;
}

export async function getNotifications(userId: string): Promise<NotificationRow[]> {
  const { data, error } = await requireSupabase().from("notifications")
    .select("id,title,body,notification_type,related_entity_type,related_entity_id,is_read,created_at")
    .eq("recipient_id", userId).order("created_at", { ascending: false }).limit(5);
  if (error) throw error;
  return (data ?? []) as NotificationRow[];
}

export async function markNotificationRead(notificationId: string, userId: string): Promise<void> {
  const { error } = await requireSupabase().from("notifications").update({ is_read: true })
    .eq("id", notificationId).eq("recipient_id", userId).eq("is_read", false);
  if (error) throw error;
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  const { error } = await requireSupabase().from("notifications").update({ is_read: true })
    .eq("recipient_id", userId).eq("is_read", false);
  if (error) throw error;
}

export function subscribeToNotifications(
  userId: string,
  onInsert: (notification: NotificationRow) => void,
  onUpdate: (notification: NotificationRow) => void,
  onStatus?: (status: string) => void,
): () => void {
  if (!supabase || !userId) return () => undefined;
  const client = supabase;
  const channel = client.channel("notifications:" + userId)
    .on("postgres_changes", {
      event: "INSERT", schema: "public", table: "notifications",
      filter: "recipient_id=eq." + userId,
    }, (payload) => {
      const inserted = payload.new as NotificationRow;
      if (inserted?.id) onInsert(inserted);
    })
    .on("postgres_changes", {
      event: "UPDATE", schema: "public", table: "notifications",
      filter: "recipient_id=eq." + userId,
    }, (payload) => {
      const updated = payload.new as NotificationRow;
      if (updated?.id) onUpdate(updated);
    })
    .subscribe((status) => onStatus?.(String(status)));
  return () => { void client.removeChannel(channel); };
}

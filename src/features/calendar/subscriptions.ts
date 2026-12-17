import { supabase } from "../../lib/supabase";

export type CalendarFeedCredential = { id: string; url: string };

function requireSupabase() {
  if (!supabase) throw new Error("O serviço de calendário não está configurado.");
  return supabase;
}

export async function createCalendarFeedToken(): Promise<CalendarFeedCredential> {
  const baseUrl = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, "");
  if (!baseUrl) throw new Error("O endereço do serviço de calendário não está configurado.");

  const { data, error } = await requireSupabase().rpc("create_calendar_feed_token");
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.token_id || !row?.token) throw new Error("O serviço não retornou um link de calendário válido.");

  return {
    id: String(row.token_id),
    url: baseUrl + "/functions/v1/calendar-feed?token=" + encodeURIComponent(String(row.token)),
  };
}

export async function revokeCalendarFeedToken(tokenId: string): Promise<void> {
  const { data, error } = await requireSupabase().rpc("revoke_calendar_feed_token", {
    p_token_id: tokenId,
  });
  if (error) throw error;
  if (data !== true) throw new Error("O link já estava revogado ou não pertence a esta conta.");
}

import { supabase } from "../../lib/supabase";

export type DashboardSummary = {
  lessonsToday: number;
  pendingCorrections: number;
  activeStudents: number;
};

export async function getDashboardSummary(referenceDate: Date = new Date()): Promise<DashboardSummary> {
  if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");

  const { data, error } = await supabase.rpc("get_admin_dashboard_summary", {
    p_reference_at: referenceDate.toISOString(),
  });
  if (error) throw error;

  const row = Array.isArray(data) ? data[0] : data;
  const summary = row as {
    lessons_today?: number | string;
    pending_corrections?: number | string;
    active_students?: number | string;
  } | null;

  return {
    lessonsToday: Number(summary?.lessons_today ?? 0),
    pendingCorrections: Number(summary?.pending_corrections ?? 0),
    activeStudents: Number(summary?.active_students ?? 0),
  };
}

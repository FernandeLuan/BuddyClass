import { supabase } from "../../lib/supabase";

export type DashboardSummary = {
  lessonsToday: number;
  pendingCorrections: number;
  activeStudents: number;
};

export async function getDashboardSummary(referenceDate: Date = new Date()): Promise<DashboardSummary> {
  if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
  const todayStart = new Date(referenceDate);
  todayStart.setHours(0, 0, 0, 0);
  const tomorrowStart = new Date(todayStart);
  tomorrowStart.setDate(tomorrowStart.getDate() + 1);

  const [todayResult, studentsResult, pendingCorrectionsResult] = await Promise.all([
    supabase.from("class_sessions").select("id", { count: "exact", head: true })
      .gte("starts_at", todayStart.toISOString())
      .lt("starts_at", tomorrowStart.toISOString())
      .neq("status", "canceled"),
    supabase.from("student_profiles")
      .select("profile_id,profile:profiles!student_profiles_profile_id_fkey!inner(role)", { count: "exact", head: true })
      .eq("account_status", "active")
      .eq("profile.role", "student"),
    supabase.from("student_responses")
      .select("id,evaluation_attempts!left(id)", { count: "exact", head: true })
      .is("evaluation_attempts.id", null),
  ]);
  for (const result of [todayResult, studentsResult, pendingCorrectionsResult]) {
    if (result.error) throw result.error;
  }
  return {
    lessonsToday: todayResult.count ?? 0,
    pendingCorrections: pendingCorrectionsResult.count ?? 0,
    activeStudents: studentsResult.count ?? 0,
  };
}

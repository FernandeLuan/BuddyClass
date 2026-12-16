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

  const [todayResult, studentsResult, responsesResult] = await Promise.all([
    supabase.from("class_sessions").select("id", { count: "exact", head: true })
      .gte("starts_at", todayStart.toISOString())
      .lt("starts_at", tomorrowStart.toISOString())
      .neq("status", "canceled"),
    supabase.from("student_profiles")
      .select("profile_id,profile:profiles!student_profiles_profile_id_fkey!inner(role)", { count: "exact", head: true })
      .eq("account_status", "active")
      .eq("profile.role", "student"),
    supabase.from("student_responses")
      .select("id,evaluation_attempts!left(id,evaluator,published_at)")
      .order("submitted_at", { ascending: false })
      .limit(150),
  ]);
  for (const result of [todayResult, studentsResult, responsesResult]) {
    if (result.error) throw result.error;
  }
  const pendingCorrections = (responsesResult.data ?? []).filter(response =>
    !response.evaluation_attempts?.some(evaluation =>
      evaluation.evaluator === "teacher" && Boolean(evaluation.published_at),
    ),
  ).length;
  return {
    lessonsToday: todayResult.count ?? 0,
    pendingCorrections,
    activeStudents: studentsResult.count ?? 0,
  };
}

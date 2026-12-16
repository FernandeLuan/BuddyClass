import { supabase } from "../../lib/supabase";
import { hasPublishedTeacherEvaluation } from "../shared/domain";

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
      .select("id")
      .order("submitted_at", { ascending: false })
      .limit(150),
  ]);
  for (const result of [todayResult, studentsResult, responsesResult]) {
    if (result.error) throw result.error;
  }

  const responseIds = (responsesResult.data ?? []).map(response => response.id);
  const evaluationsResult = responseIds.length
    ? await supabase.from("evaluation_attempts")
        .select("response_id,evaluator,published_at")
        .in("response_id", responseIds)
    : { data: [], error: null };
  if (evaluationsResult.error) throw evaluationsResult.error;

  const evaluationsByResponse = new Map<string, { evaluator: string; published_at: string | null }[]>();
  for (const evaluation of evaluationsResult.data ?? []) {
    const rows = evaluationsByResponse.get(evaluation.response_id) ?? [];
    rows.push({ evaluator: evaluation.evaluator, published_at: evaluation.published_at });
    evaluationsByResponse.set(evaluation.response_id, rows);
  }
  const pendingCorrections = responseIds.filter(responseId =>
    !hasPublishedTeacherEvaluation(evaluationsByResponse.get(responseId)),
  ).length;
  return {
    lessonsToday: todayResult.count ?? 0,
    pendingCorrections,
    activeStudents: studentsResult.count ?? 0,
  };
}

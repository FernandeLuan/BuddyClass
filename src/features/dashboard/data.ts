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

  const [todayResult, studentsResult] = await Promise.all([
    supabase.from("class_sessions").select("id", { count: "exact", head: true })
      .gte("starts_at", todayStart.toISOString())
      .lt("starts_at", tomorrowStart.toISOString())
      .neq("status", "canceled"),
    supabase.from("student_profiles")
      .select("profile_id,profile:profiles!student_profiles_profile_id_fkey!inner(role)", { count: "exact", head: true })
      .eq("account_status", "active")
      .eq("profile.role", "student"),
  ]);
  for (const result of [todayResult, studentsResult]) {
    if (result.error) throw result.error;
  }

  // Read every response in stable pages. A fixed limit silently hid older
  // ungraded work once a teacher had more than 150 submissions.
  const pageSize = 500;
  const responseIds: string[] = [];
  for (let offset = 0; ; offset += pageSize) {
    const result = await supabase.from("student_responses")
      .select("id")
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (result.error) throw result.error;
    const page = result.data ?? [];
    responseIds.push(...page.map(response => response.id));
    if (page.length < pageSize) break;
  }

  // Only published teacher evaluations clear an item from the correction
  // queue. Paginate this table too, rather than relying on a large IN clause.
  const publishedTeacherResponseIds = new Set<string>();
  for (let offset = 0; ; offset += pageSize) {
    const result = await supabase.from("evaluation_attempts")
      .select("id,response_id")
      .eq("evaluator", "teacher")
      .not("published_at", "is", null)
      .order("id", { ascending: true })
      .range(offset, offset + pageSize - 1);
    if (result.error) throw result.error;
    const page = result.data ?? [];
    for (const evaluation of page) publishedTeacherResponseIds.add(evaluation.response_id);
    if (page.length < pageSize) break;
  }

  const pendingCorrections = responseIds.filter(responseId =>
    !publishedTeacherResponseIds.has(responseId),
  ).length;
  return {
    lessonsToday: todayResult.count ?? 0,
    pendingCorrections,
    activeStudents: studentsResult.count ?? 0,
  };
}

import { useCachedQuery } from "./queryCache";
import { supabase } from "./supabase";
import type { CalendarSession } from "../components/ui/MonthCalendar";

export function useMonthlyClassSessions(month: Date, classIds?: readonly string[]) {
  const year = month.getFullYear();
  const monthIndex = month.getMonth();
  const monthKey = year + "-" + String(monthIndex + 1).padStart(2, "0");
  const start = new Date(year, monthIndex, 1);
  const end = new Date(year, monthIndex + 1, 1);
  const classScope = classIds === undefined ? "all" : [...classIds].sort().join(",");

  return useCachedQuery<CalendarSession[]>(
    "calendar:month:" + monthKey + (classIds === undefined ? "" : ":classes:" + classScope),
    async () => {
      if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
      if (classIds !== undefined && classIds.length === 0) return [];
      let query = supabase.from("class_sessions")
        .select("id,class_id,starts_at,duration_minutes,meet_url,status,class:classes(name)")
        .gte("starts_at", start.toISOString())
        .lt("starts_at", end.toISOString());
      if (classIds !== undefined) query = query.in("class_id", [...classIds]);
      const { data, error } = await query
        .neq("status", "canceled")
        .order("starts_at")
        .limit(500);
      if (error) throw error;

      const rows = (data ?? []) as Array<{
        id: string;
        class_id: string;
        starts_at: string;
        duration_minutes: number;
        meet_url: string | null;
        status: string;
        class: { name: string } | Array<{ name: string }> | null;
      }>;

      return rows.map((row) => {
        const relatedClass = Array.isArray(row.class) ? row.class[0] : row.class;
        return {
        id: row.id,
        class_id: row.class_id,
        starts_at: row.starts_at,
        duration_minutes: row.duration_minutes,
        meet_url: row.meet_url,
        status: row.status,
        class_name: relatedClass?.name ?? "Turma",
        };
      });
    },
    60_000,
  );
}

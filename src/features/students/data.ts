import { supabase } from "../../lib/supabase";
import type { StudentRow } from "../../app/types";

export type StudentDirectoryData = {
  students: StudentRow[];
  classes: { id: string; name: string }[];
};

export async function getStudentDirectory(): Promise<StudentDirectoryData> {
  if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
  const [studentQuery, classQuery] = await Promise.all([
    supabase.from("student_profiles")
      .select("profile_id,account_status,entry_date,profile:profiles!student_profiles_profile_id_fkey!inner(full_name,email,role)")
      .eq("profile.role", "student").order("entry_date", { ascending: false }),
    supabase.from("classes").select("id,name").order("name"),
  ]);
  if (studentQuery.error) throw studentQuery.error;
  if (classQuery.error) throw classQuery.error;
  return {
    students: (studentQuery.data ?? []) as unknown as StudentRow[],
    classes: (classQuery.data ?? []) as { id: string; name: string }[],
  };
}

import { supabase } from "../../lib/supabase";

export type ClassRow = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  meet_url: string | null;
};
export type ModuleRow = {
  id: string;
  title: string;
  position: number;
  course_id: string;
  archived_at: string | null;
};
export type CourseRow = { id: string; name: string; language_code: string };
export type ClassCatalog = { classes: ClassRow[]; courses: CourseRow[]; modules: ModuleRow[] };
export type ClassDetail = {
  students: { student_id: string; full_name: string; status: string; enrolled_at: string }[];
  availableStudents: { profile_id: string; full_name: string }[];
  modules: { module_id: string; position: number }[];
};
type EnrollmentRow = { student_id: string; status: string; enrolled_at: string };

function requireSupabase() {
  if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
  return supabase;
}

export async function getClassCatalog(): Promise<ClassCatalog> {
  const client = requireSupabase();
  const [classesQuery, coursesQuery, modulesQuery] = await Promise.all([
    client.from("classes").select("id,name,description,status,meet_url").order("created_at", { ascending: false }),
    client.from("courses").select("id,name,language_code").order("name"),
    client.from("modules").select("id,title,position,course_id,archived_at").order("course_id").order("position"),
  ]);
  if (classesQuery.error) throw classesQuery.error;
  if (coursesQuery.error) throw coursesQuery.error;
  if (modulesQuery.error) throw modulesQuery.error;
  return {
    classes: (classesQuery.data ?? []) as ClassRow[],
    courses: (coursesQuery.data ?? []) as CourseRow[],
    modules: (modulesQuery.data ?? []) as ModuleRow[],
  };
}

export async function getClassDetail(classId: string | null): Promise<ClassDetail> {
  const empty: ClassDetail = { students: [], availableStudents: [], modules: [] };
  if (!classId) return empty;
  const client = requireSupabase();
  const [enrollmentsQuery, modulesQuery, activeStudentsQuery] = await Promise.all([
    client.from("enrollments").select("student_id,status,enrolled_at")
      .eq("class_id", classId).order("enrolled_at", { ascending: false }),
    client.from("class_modules").select("module_id,position")
      .eq("class_id", classId).order("position"),
    client.from("student_profiles")
      .select("profile_id,profile:profiles!student_profiles_profile_id_fkey!inner(full_name,role)")
      .eq("account_status", "active").eq("profile.role", "student")
      .order("entry_date", { ascending: false }),
  ]);
  if (enrollmentsQuery.error) throw enrollmentsQuery.error;
  if (modulesQuery.error) throw modulesQuery.error;
  if (activeStudentsQuery.error) throw activeStudentsQuery.error;

  const enrollments = (enrollmentsQuery.data ?? []) as EnrollmentRow[];
  const studentIds = [...new Set(enrollments.map((row) => row.student_id))];
  const activeStudentNames = new Map(
    (activeStudentsQuery.data ?? []).map((row) => {
      const profile = Array.isArray(row.profile) ? row.profile[0] : row.profile;
      return [row.profile_id, profile?.full_name ?? "Nome não informado"] as const;
    }),
  );
  // Reuse names already returned by the active-student query. Only fetch profiles
  // missing from that result (for example, students now marked inactive).
  const missingStudentIds = studentIds.filter((id) => !activeStudentNames.has(id));
  const profilesQuery = missingStudentIds.length
    ? await client.from("profiles").select("id,full_name").in("id", missingStudentIds)
    : { data: [], error: null };
  if (profilesQuery.error) throw profilesQuery.error;
  const names = new Map(activeStudentNames);
  for (const profile of profilesQuery.data ?? []) names.set(profile.id, profile.full_name);
  const activeEnrolledIds = new Set(
    enrollments.filter((row) => row.status === "active").map((row) => row.student_id),
  );
  const availableStudents = (activeStudentsQuery.data ?? [])
    .filter((row) => !activeEnrolledIds.has(row.profile_id))
    .map((row) => {
      const profile = Array.isArray(row.profile) ? row.profile[0] : row.profile;
      return { profile_id: row.profile_id, full_name: profile?.full_name ?? "Nome não informado" };
    });
  return {
    students: enrollments.map((row) => ({
      ...row,
      full_name: names.get(row.student_id) ?? "Nome não localizado",
    })),
    availableStudents,
    modules: (modulesQuery.data ?? []) as ClassDetail["modules"],
  };
}

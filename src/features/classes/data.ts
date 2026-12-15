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


export type ClassRecordInput = {
  name: string;
  description: string | null;
  meet_url: string | null;
  status: string;
  updated_at: string;
};

export async function getClassOptions(): Promise<{ id: string; name: string; meet_url: string | null }[]> {
  const { data, error } = await requireSupabase().from("classes")
    .select("id,name,meet_url").order("name");
  if (error) throw error;
  return (data ?? []) as { id: string; name: string; meet_url: string | null }[];
}

export async function saveClassRecord(values: ClassRecordInput, classId?: string | null): Promise<void> {
  const client = requireSupabase();
  const result = classId
    ? await client.from("classes").update(values).eq("id", classId)
    : await client.from("classes").insert(values);
  if (result.error) throw result.error;
}

export async function removeClassRecord(classId: string): Promise<void> {
  const { error } = await requireSupabase().from("classes").delete().eq("id", classId);
  if (error) throw error;
}

export async function enrollStudentsInClass(classId: string, studentIds: string[]): Promise<void> {
  if (!studentIds.length) return;
  const rows = studentIds.map((studentId) => ({
    class_id: classId,
    student_id: studentId,
    status: "active",
    ended_at: null,
  }));
  const { error } = await requireSupabase().from("enrollments")
    .upsert(rows, { onConflict: "class_id,student_id" });
  if (error) throw error;
}

export async function linkModulesToClass(
  classId: string,
  modules: { module_id: string; position: number }[],
): Promise<void> {
  if (!modules.length) return;
  const rows = modules.map((module) => ({ class_id: classId, ...module }));
  const { error } = await requireSupabase().from("class_modules")
    .upsert(rows, { onConflict: "class_id,module_id" });
  if (error) throw error;
}

export async function unlinkClassModule(classId: string, moduleId: string): Promise<void> {
  const { error } = await requireSupabase().rpc("unlink_class_module", {
    p_class_id: classId,
    p_module_id: moduleId,
  });
  if (error) throw error;
}

function classSessionStartsAt(date: string, time: string): string {
  const value = new Date(date + "T" + time + ":00-03:00");
  if (Number.isNaN(value.getTime())) throw new Error("Informe uma data e um horário válidos.");
  return value.toISOString();
}

export type CreateClassSessionInput = {
  classId: string;
  date: string;
  time: string;
  durationMinutes: number;
  meetUrl: string | null;
  endsOn?: string | null;
};

export async function createClassSession(input: CreateClassSessionInput): Promise<number> {
  const client = requireSupabase();
  if (!input.endsOn) {
    const { error } = await client.from("class_sessions").insert({
      class_id: input.classId,
      starts_at: classSessionStartsAt(input.date, input.time),
      duration_minutes: input.durationMinutes,
      timezone: "America/Sao_Paulo",
      meet_url: input.meetUrl,
    });
    if (error) throw error;
    return 1;
  }

  const cursor = new Date(input.date + "T12:00:00");
  const lastDate = new Date(input.endsOn + "T12:00:00");
  if (lastDate < cursor) throw new Error("A data final deve ser posterior à data inicial.");
  const occurrences: string[] = [];
  while (cursor <= lastDate && occurrences.length <= 52) {
    const dateKey = [
      cursor.getFullYear(),
      String(cursor.getMonth() + 1).padStart(2, "0"),
      String(cursor.getDate()).padStart(2, "0"),
    ].join("-");
    occurrences.push(classSessionStartsAt(dateKey, input.time));
    cursor.setDate(cursor.getDate() + 7);
  }
  if (occurrences.length > 52) throw new Error("Limite de 52 encontros por recorrência.");

  const firstDate = new Date(input.date + "T12:00:00");
  const { data: rule, error: ruleError } = await client.from("recurrence_rules")
    .insert({
      class_id: input.classId,
      weekday: firstDate.getDay(),
      local_time: input.time + ":00",
      duration_minutes: input.durationMinutes,
      timezone: "America/Sao_Paulo",
      starts_on: input.date,
      ends_on: input.endsOn,
      meet_url: input.meetUrl,
      active: true,
    })
    .select("id")
    .single();
  if (ruleError) throw ruleError;

  const rows = occurrences.map((starts_at) => ({
    class_id: input.classId,
    recurrence_rule_id: rule.id,
    starts_at,
    duration_minutes: input.durationMinutes,
    timezone: "America/Sao_Paulo",
    meet_url: input.meetUrl,
  }));
  const { error: sessionsError } = await client.from("class_sessions").insert(rows);
  if (sessionsError) throw sessionsError;
  return occurrences.length;
}

export async function rescheduleClassSession(sessionId: string, date: string, time: string): Promise<void> {
  const { error } = await requireSupabase().from("class_sessions")
    .update({ starts_at: classSessionStartsAt(date, time) })
    .eq("id", sessionId);
  if (error) throw error;
}

export async function cancelClassSession(sessionId: string): Promise<void> {
  const { error } = await requireSupabase().from("class_sessions")
    .update({ status: "canceled" })
    .eq("id", sessionId);
  if (error) throw error;
}

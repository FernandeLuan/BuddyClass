import { supabase } from "../../lib/supabase";

export type ClassRow = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  meet_url: string | null;
  auxiliary_content_title: string | null;
  auxiliary_content_url: string | null;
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
export type ClassRecurrenceRow = {
  id: string;
  weekday: number;
  local_time: string;
  duration_minutes: number;
  timezone: string;
  starts_on: string;
  ends_on: string | null;
  meet_url: string | null;
  active: boolean;
};
export type ClassAttendanceStatus = "present" | "absent" | "excused";
export type ClassSessionAttendanceSummary = {
  id: string;
  starts_at: string;
  duration_minutes: number;
  status: string;
  attendance_count: number;
};
export type ClassDetail = {
  students: { enrollment_id: string; student_id: string; full_name: string; status: string; enrolled_at: string; ended_at: string | null }[];
  availableStudents: { profile_id: string; full_name: string }[];
  modules: { module_id: string; position: number }[];
  recurrences: ClassRecurrenceRow[];
};
type EnrollmentRow = { id: string; student_id: string; status: string; enrolled_at: string; ended_at: string | null };

function requireSupabase() {
  if (!supabase) throw new Error("O Supabase ainda não está configurado neste ambiente.");
  return supabase;
}

export async function getClassCatalog(): Promise<ClassCatalog> {
  const client = requireSupabase();
  const [classesQuery, coursesQuery, modulesQuery] = await Promise.all([
    client.from("classes").select("id,name,description,status,meet_url,auxiliary_content_title,auxiliary_content_url").order("created_at", { ascending: false }),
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
  const empty: ClassDetail = { students: [], availableStudents: [], modules: [], recurrences: [] };
  if (!classId) return empty;
  const client = requireSupabase();
  const [enrollmentsQuery, modulesQuery, activeStudentsQuery, recurrenceQuery] = await Promise.all([
    client.from("enrollments").select("id,student_id,status,enrolled_at,ended_at")
      .eq("class_id", classId).order("enrolled_at", { ascending: false }),
    client.from("class_modules").select("module_id,position")
      .eq("class_id", classId).order("position"),
    client.from("student_profiles")
      .select("profile_id,profile:profiles!student_profiles_profile_id_fkey!inner(full_name,role)")
      .eq("account_status", "active").eq("profile.role", "student")
      .order("entry_date", { ascending: false }),
    client.from("recurrence_rules")
      .select("id,weekday,local_time,duration_minutes,timezone,starts_on,ends_on,meet_url,active")
      .eq("class_id", classId).eq("active", true).order("weekday").order("local_time"),
  ]);
  if (enrollmentsQuery.error) throw enrollmentsQuery.error;
  if (modulesQuery.error) throw modulesQuery.error;
  if (activeStudentsQuery.error) throw activeStudentsQuery.error;
  if (recurrenceQuery.error) throw recurrenceQuery.error;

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
      enrollment_id: row.id,
      student_id: row.student_id,
      status: row.status,
      enrolled_at: row.enrolled_at,
      ended_at: row.ended_at,
      full_name: names.get(row.student_id) ?? "Nome não localizado",
    })),
    availableStudents,
    modules: (modulesQuery.data ?? []) as ClassDetail["modules"],
    recurrences: (recurrenceQuery.data ?? []) as ClassRecurrenceRow[],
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

export async function updateClassLessonMaterials(classId:string,title:string,url:string|null):Promise<void>{
  const cleanTitle=title.trim().slice(0,120)||"Materiais das aulas";
  const cleanUrl=url?.trim()||null;
  if(cleanUrl&&(!/^https:\/\//i.test(cleanUrl)||cleanUrl.length>2048||/\s/.test(cleanUrl))){
    throw new Error("Informe um link HTTPS válido do Google Drive.");
  }
  const {data,error}=await requireSupabase().from("classes")
    .update({auxiliary_content_title:cleanUrl?cleanTitle:null,auxiliary_content_url:cleanUrl,updated_at:new Date().toISOString()})
    .eq("id",classId).select("id").maybeSingle();
  if(error)throw error;
  if(!data)throw new Error("A turma não foi encontrada ou você não tem permissão para alterá-la.");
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

export async function removeStudentFromClass(classId: string, studentId: string): Promise<void> {
  const { data, error } = await requireSupabase().from("enrollments")
    .update({ status: "withdrawn", ended_at: new Date().toISOString() })
    .eq("class_id", classId)
    .eq("student_id", studentId)
    .eq("status", "active")
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("A matrícula não está ativa ou já foi removida.");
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
};

export async function createClassSession(input: CreateClassSessionInput): Promise<number> {
  const { error } = await requireSupabase().from("class_sessions").insert({
    class_id: input.classId,
    starts_at: classSessionStartsAt(input.date, input.time),
    duration_minutes: input.durationMinutes,
    timezone: "America/Sao_Paulo",
    meet_url: input.meetUrl,
  });
  if (error) throw error;
  return 1;
}

export type CreateClassWeeklyScheduleInput = {
  classId: string;
  weekdays: number[];
  time: string;
  durationMinutes: number;
  startsOn: string;
  endsOn: string;
  meetUrl: string | null;
};

export type CreateClassWeeklyScheduleResult = {
  rules_created: number;
  sessions_created: number;
};

export async function createClassWeeklySchedule(
  input: CreateClassWeeklyScheduleInput,
): Promise<CreateClassWeeklyScheduleResult> {
  if (!input.weekdays.length) throw new Error("Selecione pelo menos um dia da semana.");
  const { data, error } = await requireSupabase().rpc("create_class_weekly_schedule", {
    p_class_id: input.classId,
    p_weekdays: input.weekdays,
    p_local_time: input.time,
    p_duration_minutes: input.durationMinutes,
    p_starts_on: input.startsOn,
    p_ends_on: input.endsOn,
    p_meet_url: input.meetUrl,
  });
  if (error) throw error;
  const result = Array.isArray(data) ? data[0] : data;
  if (!result) throw new Error("O agendamento não retornou um resultado válido.");
  return result as CreateClassWeeklyScheduleResult;
}

export async function updateClassRecurrence(
  ruleId: string,
  time: string,
  durationMinutes: number,
  meetUrl: string | null,
): Promise<number> {
  const { data, error } = await requireSupabase().rpc("update_class_recurrence", {
    p_rule_id: ruleId,
    p_local_time: time,
    p_duration_minutes: durationMinutes,
    p_meet_url: meetUrl,
  });
  if (error) throw error;
  return Number(data ?? 0);
}

export async function cancelClassRecurrence(ruleId: string): Promise<number> {
  const { data, error } = await requireSupabase().rpc("cancel_class_recurrence", {
    p_rule_id: ruleId,
  });
  if (error) throw error;
  return Number(data ?? 0);
}

export async function rescheduleClassSession(
  sessionId: string,
  date: string,
  time: string,
  durationMinutes: number,
  meetUrl: string | null,
): Promise<void> {
  const { data, error } = await requireSupabase().from("class_sessions")
    .update({
      starts_at: classSessionStartsAt(date, time),
      duration_minutes: durationMinutes,
      meet_url: meetUrl,
    })
    .eq("id", sessionId)
    .eq("status", "scheduled")
    .select("id")
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Somente encontros ainda agendados podem ser editados.");
}

export async function cancelClassSession(sessionId: string): Promise<void> {
  const { error } = await requireSupabase().from("class_sessions")
    .update({ status: "canceled" })
    .eq("id", sessionId);
  if (error) throw error;
}



export async function getClassSessionAttendanceSummaries(classId:string):Promise<ClassSessionAttendanceSummary[]>{
  if(!classId)return [];
  const {data,error}=await requireSupabase().from("class_sessions")
    .select("id,starts_at,duration_minutes,status,class_session_attendance(count)")
    .eq("class_id",classId)
    .lte("starts_at",new Date().toISOString())
    .neq("status","canceled")
    .order("starts_at",{ascending:false})
    .limit(12);
  if(error)throw error;
  const rows=(data??[]) as unknown as Array<{
    id:string;starts_at:string;duration_minutes:number;status:string;
    class_session_attendance:{count:number}[]|null;
  }>;
  const now=Date.now();
  return rows
    .filter(row=>new Date(row.starts_at).getTime()+row.duration_minutes*60_000<=now)
    .map(row=>({
      id:row.id,
      starts_at:row.starts_at,
      duration_minutes:row.duration_minutes,
      status:row.status,
      attendance_count:row.class_session_attendance?.[0]?.count??0,
    }));
}

export async function getClassSessionAttendance(
  sessionId:string,
):Promise<{enrollment_id:string;status:ClassAttendanceStatus}[]>{
  const {data,error}=await requireSupabase().from("class_session_attendance")
    .select("enrollment_id,status")
    .eq("class_session_id",sessionId)
    .order("marked_at");
  if(error)throw error;
  return (data??[]) as {enrollment_id:string;status:ClassAttendanceStatus}[];
}

export async function saveClassSessionAttendance(
  sessionId:string,
  attendance:{enrollment_id:string;status:ClassAttendanceStatus}[],
):Promise<void>{
  if(!attendance.length)throw new Error("A turma não possui alunos ativos para registrar.");
  const {error}=await requireSupabase().rpc("save_class_session_attendance",{
    p_class_session_id:sessionId,
    p_attendance:attendance,
  });
  if(error)throw error;
}

export type MonthlyClassSession = {
  id: string; class_id: string; starts_at: string; duration_minutes: number;
  meet_url: string | null; status: string; class_name: string;
};

export async function getMonthlyClassSessions(month: Date): Promise<MonthlyClassSession[]> {
  const start = new Date(month.getFullYear(), month.getMonth(), 1);
  const end = new Date(month.getFullYear(), month.getMonth() + 1, 1);
  const { data, error } = await requireSupabase().from("class_sessions")
    .select("id,class_id,starts_at,duration_minutes,meet_url,status,class:classes(name)")
    .gte("starts_at", start.toISOString()).lt("starts_at", end.toISOString())
    .neq("status", "canceled").order("starts_at").limit(500);
  if (error) throw error;
  return (data ?? []).map((row) => {
    const relatedClass = Array.isArray(row.class) ? row.class[0] : row.class;
    return {
      id: row.id, class_id: row.class_id, starts_at: row.starts_at,
      duration_minutes: row.duration_minutes, meet_url: row.meet_url,
      status: row.status, class_name: relatedClass?.name ?? "Turma",
    };
  });
}

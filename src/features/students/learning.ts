import { supabase } from "../../lib/supabase";
import { relationOne } from "../shared/domain";
import { normalizeStudentClassName } from "./className";

export type StudentLearningAnswerType = "written" | "fill_blank" | "multiple_choice" | "matching";
export type StudentLearningAnswerOptions = { choices?: string[]; left_items?: string[]; right_items?: string[] };
export type StudentLearningItem = {
  id:string; activity_id:string; prompt:string; context:string|null; position:number;
  answer_type:StudentLearningAnswerType; answer_options:StudentLearningAnswerOptions;
};
export type StudentLearningResponse = {
  id:string; enrollment_id:string; activity_id:string; response_text:string; attempt_number:number; submitted_at:string;
};
export type StudentLearningItemFeedback = {
  activity_item_id:string; result:"correct"|"needs_revision"; feedback:string;
};
export type StudentLearningEvaluation = {
  id:string; response_id:string; result:string; feedback:string; published_at:string; created_at:string;
  item_feedback:StudentLearningItemFeedback[];
};
export type StudentLearningActivity = {
  id:string; title:string; instructions:string; due_at:string|null; module_id:string; position:number;
};
export type StudentLearningModule = {id:string;title:string;position:number};
export type StudentModuleAssignment = {class_id:string;module_id:string};
export type StudentModuleActivityPreview = {
  class_id:string;module_id:string;activity_position:number;activity_id:string|null;activity_title:string|null;is_released:boolean;
};
export type StudentClassOverview = {
  class_id:string;
  class_name:string;
  class_description:string|null;
  meet_url:string|null;
  materials_title:string|null;
  materials_url:string|null;
  classmates:{full_name:string;is_self:boolean}[];
  upcoming_sessions:{id:string;starts_at:string;duration_minutes:number;meet_url:string|null}[];
};
export type StudentDashboardContextData = {
  enrollments: { id: string; class_id: string }[];
  classes: StudentClassOverview[];
  individualMaterialUrl: string | null;
  summary: {
    total_activities: number;
    completed_activities: number;
    available_activities: number;
    pending_corrections: number;
  };
  attendanceStreak: StudentAttendanceStreak;
  unreadFeedbackCount: number;
};

export type StudentLearningData = {
  enrollments:{id:string;class_id:string}[];
  classes:StudentClassOverview[];
  modules:StudentLearningModule[];
  moduleAssignments:StudentModuleAssignment[];
  modulePreviews:StudentModuleActivityPreview[];
  moduleActivityCounts:Record<string,number>;
  activities:StudentLearningActivity[];
  items:StudentLearningItem[];
  responses:StudentLearningResponse[];
  evaluations:StudentLearningEvaluation[];
  moduleReleases:{activity_id:string;class_id:string;module_id:string}[];
};

function requireSupabase(){
  if(!supabase)throw new Error("Supabase não configurado.");
  return supabase;
}

function emptyAttendanceStreak(): StudentAttendanceStreak {
  return {
    current_streak: 0,
    best_streak: 0,
    total_attended_count: 0,
    last_attended_at: null,
    recent_sessions: [],
  };
}

function normalizeAttendanceStreak(value: unknown): StudentAttendanceStreak {
  if (!value || typeof value !== "object") return emptyAttendanceStreak();
  const record = value as Partial<StudentAttendanceStreak>;
  return {
    current_streak: Number(record.current_streak ?? 0),
    best_streak: Number(record.best_streak ?? 0),
    total_attended_count: Number(record.total_attended_count ?? 0),
    last_attended_at: record.last_attended_at ?? null,
    recent_sessions: Array.isArray(record.recent_sessions)
      ? (record.recent_sessions as StudentAttendanceRecentSession[]).map(session=>({
          ...session,
          class_name: normalizeStudentClassName(session.class_name),
        }))
      : [],
  };
}

export async function getStudentDashboardContext(): Promise<StudentDashboardContextData> {
  const { data, error } = await requireSupabase().rpc("get_student_dashboard_context");
  if (error) throw error;

  const value = data && typeof data === "object"
    ? data as Record<string, unknown>
    : {};
  const rawSummary = value.summary && typeof value.summary === "object"
    ? value.summary as Record<string, unknown>
    : {};
  const rawClasses = Array.isArray(value.classes) ? value.classes : [];
  const rawEnrollments = Array.isArray(value.enrollments) ? value.enrollments : [];

  return {
    enrollments: rawEnrollments as StudentDashboardContextData["enrollments"],
    classes: rawClasses.map((row) => {
      const item = row as Record<string, unknown>;
      return {
        class_id: String(item.class_id ?? ""),
        class_name: normalizeStudentClassName(String(item.class_name ?? "Sua turma")),
        class_description: item.class_description as string | null,
        meet_url: item.meet_url as string | null,
        materials_title: item.materials_title as string | null,
        materials_url: item.materials_url as string | null,
        classmates: Array.isArray(item.classmates)
          ? item.classmates as StudentClassOverview["classmates"]
          : [],
        upcoming_sessions: Array.isArray(item.upcoming_sessions)
          ? item.upcoming_sessions as StudentClassOverview["upcoming_sessions"]
          : [],
      };
    }),
    individualMaterialUrl: typeof value.individual_material_url === "string"
      ? value.individual_material_url
      : null,
    summary: {
      total_activities: Number(rawSummary.total_activities ?? 0),
      completed_activities: Number(rawSummary.completed_activities ?? 0),
      available_activities: Number(rawSummary.available_activities ?? 0),
      pending_corrections: Number(rawSummary.pending_corrections ?? 0),
    },
    attendanceStreak: normalizeAttendanceStreak(value.attendance_streak),
    unreadFeedbackCount: Number(value.unread_feedback_count ?? 0),
  };
}

function emptyLearningData(
  enrollments:StudentLearningData["enrollments"],
):StudentLearningData{
  return {enrollments,classes:[],modules:[],moduleAssignments:[],modulePreviews:[],moduleActivityCounts:{},
    activities:[],items:[],responses:[],evaluations:[],moduleReleases:[]};
}

/**
 * Loads only activities released to the student's active class enrollments.
 * Release filtering stays in PostgREST; the student client never downloads
 * the full activity/release catalog.
 */
export async function getStudentLearningData(userId:string):Promise<StudentLearningData>{
  const client=requireSupabase();
  const [enrollmentQuery,previewQuery]=await Promise.all([
    client.from("enrollments").select("id,class_id").eq("student_id",userId).eq("status","active"),
    client.rpc("get_student_module_activity_preview"),
  ]);
  if(enrollmentQuery.error)throw enrollmentQuery.error;
  if(previewQuery.error)throw previewQuery.error;

  const activeEnrollments=(enrollmentQuery.data??[]) as StudentLearningData["enrollments"];
  if(!activeEnrollments.length)return emptyLearningData([]);

  const enrolledClassIds=[...new Set(activeEnrollments.map(enrollment=>enrollment.class_id))];
  const assignmentsQuery=await client.from("class_modules")
    .select("class_id,module_id").in("class_id",enrolledClassIds);
  if(assignmentsQuery.error)throw assignmentsQuery.error;

  const moduleAssignments=(assignmentsQuery.data??[]) as StudentLearningData["moduleAssignments"];
  const modulePreviews=(previewQuery.data??[]) as StudentLearningData["modulePreviews"];
  const classes:StudentLearningData["classes"]=[];
  const moduleIds=[...new Set(moduleAssignments.map(assignment=>assignment.module_id))];
  if(!moduleIds.length)return {...emptyLearningData(activeEnrollments),classes,moduleAssignments,modulePreviews};

  const modulesQuery=await client.from("modules").select("id,title,position")
    .in("id",moduleIds).order("position");
  if(modulesQuery.error)throw modulesQuery.error;
  const modules=(modulesQuery.data??[]) as StudentLearningData["modules"];
  const moduleActivityCounts=modulePreviews.reduce<Record<string,number>>((counts,preview)=>{
    counts[preview.module_id]=(counts[preview.module_id]??0)+1;
    return counts;
  },{});

  // The preview RPC returns IDs and titles only for released activities.
  // Unreleased activities are represented by position-only placeholders.
  const moduleReleases=modulePreviews
    .filter(preview=>preview.is_released&&preview.activity_id)
    .map(preview=>({
      activity_id:preview.activity_id as string,
      class_id:preview.class_id,
      module_id:preview.module_id,
    }));
  const activityIds=[...new Set(moduleReleases.map(release=>release.activity_id))];
  if(!activityIds.length){
    return {
      ...emptyLearningData(activeEnrollments),
      classes,modules,moduleAssignments,modulePreviews,moduleActivityCounts,moduleReleases,
    };
  }

  const activitiesQuery=await client.from("activities")
    .select("id,title,instructions,due_at,module_id,position")
    .in("id",activityIds).eq("active",true).order("position");
  if(activitiesQuery.error)throw activitiesQuery.error;
  const eligibleActivities=(activitiesQuery.data??[]) as StudentLearningActivity[];
  const eligibleActivityIds=eligibleActivities.map(activity=>activity.id);
  const releaseKeys=new Set(moduleReleases.map(release=>release.activity_id+":"+release.class_id));
  const eligibleEnrollments=activeEnrollments.filter(enrollment=>
    eligibleActivityIds.some(activityId=>releaseKeys.has(activityId+":"+enrollment.class_id)),
  );
  const enrollmentIds=eligibleEnrollments.map(enrollment=>enrollment.id);
  if(!enrollmentIds.length){
    return {
      ...emptyLearningData(activeEnrollments),
      classes,modules,moduleAssignments,modulePreviews,moduleActivityCounts,moduleReleases,
    };
  }

  // The overview needs submission/evaluation status for progress, but not question text.
  // Full prompts and per-question feedback are fetched only when the student opens Activities.
  const responsesQuery=await client.from("student_responses")
    .select("id,enrollment_id,activity_id,response_text,attempt_number,submitted_at")
    .in("activity_id",eligibleActivityIds).in("enrollment_id",enrollmentIds).order("submitted_at");
  if(responsesQuery.error)throw responsesQuery.error;
  const responseRows=(responsesQuery.data??[]) as StudentLearningResponse[];
  const responseIds=responseRows.map(response=>response.id);
  const evaluationsQuery=responseIds.length
    ? await client.from("evaluation_attempts")
      .select("id,response_id,result,feedback,published_at,created_at")
      .in("response_id",responseIds).not("published_at","is",null).order("created_at",{ascending:false})
    : {data:[],error:null};
  if(evaluationsQuery.error)throw evaluationsQuery.error;
  const evaluationRows=evaluationsQuery.data??[];

  return {
    enrollments:activeEnrollments,
    classes,
    modules,moduleAssignments,modulePreviews,moduleActivityCounts,
    activities:eligibleActivities,
    items:[],
    responses:responseRows,
    evaluations:evaluationRows.map(evaluation=>({
      ...evaluation,
      item_feedback:[],
    })) as StudentLearningEvaluation[],
    moduleReleases,
  };
}
export type StudentActivityContentData = {
  items: StudentLearningItem[];
  itemFeedbackByEvaluation: Record<string, StudentLearningItemFeedback[]>;
};

/** Loads question text and per-question feedback only for the active Activities screen. */
export async function getStudentActivityContentData(
  activityIds: string[],
  evaluationIds: string[],
): Promise<StudentActivityContentData> {
  if (!activityIds.length) return { items: [], itemFeedbackByEvaluation: {} };

  const client = requireSupabase();
  const [itemsQuery, feedbackQuery] = await Promise.all([
    client.from("activity_items")
      .select("id,activity_id,prompt,context,position,answer_type,answer_options")
      .in("activity_id", activityIds)
      .order("position"),
    evaluationIds.length
      ? client.from("activity_evaluation_item_feedback")
        .select("evaluation_attempt_id,activity_item_id,result,feedback")
        .in("evaluation_attempt_id", evaluationIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (itemsQuery.error) throw itemsQuery.error;
  if (feedbackQuery.error) throw feedbackQuery.error;

  const itemFeedbackByEvaluation = new Map<string, StudentLearningItemFeedback[]>();
  for (const row of feedbackQuery.data ?? []) {
    const current = itemFeedbackByEvaluation.get(row.evaluation_attempt_id) ?? [];
    current.push({
      activity_item_id: row.activity_item_id,
      result: row.result as "correct" | "needs_revision",
      feedback: row.feedback ?? "",
    });
    itemFeedbackByEvaluation.set(row.evaluation_attempt_id, current);
  }

  return {
    items: (itemsQuery.data ?? []) as StudentLearningItem[],
    itemFeedbackByEvaluation: Object.fromEntries(itemFeedbackByEvaluation),
  };
}

export async function submitStudentActivityResponse(
  enrollmentId:string,activityId:string,responseText:string,
):Promise<void>{
  const {error}=await requireSupabase().rpc("submit_student_response",{
    p_enrollment_id:enrollmentId,p_activity_id:activityId,p_response_text:responseText,
  });
  if(error)throw error;
}


export type StudentCalendarSession = {
  id: string;
  class_id: string;
  starts_at: string;
  duration_minutes: number;
  meet_url: string | null;
  status: string;
  class_name: string;
};

export async function getStudentCalendarSessions(
  classIds: string[],
  month: Date,
): Promise<StudentCalendarSession[]> {
  if (!classIds.length) return [];
  if (!supabase) throw new Error("Supabase não configurado.");
  // One bounded window feeds both the visible month and the next-lesson card.
  // Six months on either side avoids a second upcoming-lessons query.
  const start = new Date(month.getFullYear(), month.getMonth() - 6, 1);
  const end = new Date(month.getFullYear(), month.getMonth() + 7, 1);
  const { data, error } = await supabase.from("class_sessions")
    .select("id,class_id,starts_at,duration_minutes,meet_url,status,class:classes(name)")
    .in("class_id", classIds)
    .gte("starts_at", start.toISOString())
    .lt("starts_at", end.toISOString())
    .neq("status", "canceled")
    .order("starts_at")
    .limit(300);
  if (error) throw error;
  return (data ?? []).map((row) => {
    const relatedClass = relationOne(row.class as { name: string } | Array<{ name: string }> | null);
    return {
      id: row.id,
      class_id: row.class_id,
      starts_at: row.starts_at,
      duration_minutes: row.duration_minutes,
      meet_url: row.meet_url,
      status: row.status,
      class_name: normalizeStudentClassName(relatedClass?.name),
    };
  });
}

/**
 * Returns upcoming scheduled lessons for the student's active class enrollments.
 * The query stays scoped to enrolled classes and loads only the next lessons.
 */

/**
 * Counts class sessions marked completed in the student's active classes.
 * RLS limits this exact-count query to sessions from classes the student belongs to.
 * This is a class completion count, not proof of individual attendance.
 */

export type StudentAttendanceStatus = "present" | "absent";
export type StudentAttendanceRecentSession = {
  session_id:string;
  class_name:string;
  starts_at:string;
  status:StudentAttendanceStatus;
};
export type StudentAttendanceStreak = {
  current_streak:number;
  best_streak:number;
  total_attended_count:number;
  last_attended_at:string|null;
  recent_sessions:StudentAttendanceRecentSession[];
};

export async function getStudentAttendanceStreak():Promise<StudentAttendanceStreak>{
  const {data,error}=await requireSupabase().rpc("get_student_attendance_streak");
  if(error)throw error;
  return normalizeAttendanceStreak(data);
}


export async function getStudentUpcomingSessions(
  classIds: string[],
  referenceDate: Date = new Date(),
): Promise<StudentCalendarSession[]> {
  if (!classIds.length) return [];
  const client = requireSupabase();
  const { data, error } = await client.from("class_sessions")
    .select("id,class_id,starts_at,duration_minutes,meet_url,status,class:classes(name)")
    .in("class_id", classIds)
    .eq("status", "scheduled")
    .gte("starts_at", referenceDate.toISOString())
    .order("starts_at", { ascending: true })
    .limit(50);
  if (error) throw error;
  return (data ?? []).map((row) => {
    const relatedClass = relationOne(row.class as { name: string } | Array<{ name: string }> | null);
    return {
      id: row.id,
      class_id: row.class_id,
      starts_at: row.starts_at,
      duration_minutes: row.duration_minutes,
      meet_url: row.meet_url,
      status: row.status,
      class_name: normalizeStudentClassName(relatedClass?.name),
    };
  });
}

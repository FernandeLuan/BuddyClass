import { supabase } from "../../lib/supabase";
import { relationOne } from "../shared/domain";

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
  id:string; title:string; instructions:string; due_at:string|null; module_id:string;
};
export type StudentLearningModule = { id:string; title:string; position:number; course_id:string; archived_at:string|null };
export type StudentLearningModuleTotal = { module_id:string; total_activities:number };
export type StudentLearningData = {
  enrollments:{id:string;class_id:string}[];
  modules:StudentLearningModule[];
  moduleTotals:StudentLearningModuleTotal[];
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

function emptyLearningData(
  enrollments:StudentLearningData["enrollments"],
  moduleReleases:StudentLearningData["moduleReleases"]=[],
  modules:StudentLearningData["modules"]=[],
  moduleTotals:StudentLearningData["moduleTotals"]=[],
):StudentLearningData{
  return {enrollments,modules,moduleTotals,activities:[],items:[],responses:[],evaluations:[],moduleReleases};
}

/**
 * Loads only activities released to the student's active class enrollments.
 * Release filtering stays in PostgREST; the student client never downloads
 * the full activity/release catalog.
 */
export async function getStudentLearningData(userId:string):Promise<StudentLearningData>{
  const client=requireSupabase();
  const {data:enrollments,error:enrollmentError}=await client.from("enrollments")
    .select("id,class_id").eq("student_id",userId).eq("status","active");
  if(enrollmentError)throw enrollmentError;
  const activeEnrollments=(enrollments??[]) as StudentLearningData["enrollments"];
  if(!activeEnrollments.length)return emptyLearningData([]);

  const enrolledClassIds=[...new Set(activeEnrollments.map(enrollment=>enrollment.class_id))];
  const [classModulesQuery,moduleTotalsQuery]=await Promise.all([
    client.from("class_modules").select("module_id").in("class_id",enrolledClassIds),
    client.rpc("get_student_module_activity_totals"),
  ]);
  if(classModulesQuery.error)throw classModulesQuery.error;
  if(moduleTotalsQuery.error)throw moduleTotalsQuery.error;
  const moduleIds=[...new Set((classModulesQuery.data??[]).map(row=>row.module_id as string))];
  const modulesQuery=moduleIds.length
    ? await client.from("modules").select("id,title,position,course_id,archived_at")
      .in("id",moduleIds).is("archived_at",null).order("position")
    : {data:[],error:null};
  if(modulesQuery.error)throw modulesQuery.error;
  const modules=(modulesQuery.data??[]) as StudentLearningData["modules"];
  const moduleIdSet=new Set(moduleIds);
  const moduleTotals=((moduleTotalsQuery.data??[]) as StudentLearningData["moduleTotals"])
    .filter(row=>moduleIdSet.has(row.module_id));

  const batchItemsQuery=await client.from("activity_release_batch_items")
    .select("activity_id,batch:activity_release_batches!activity_release_batch_items_batch_id_fkey!inner(class_id,module_id,status)")
    .in("batch.class_id",enrolledClassIds).eq("batch.status","released");
  if(batchItemsQuery.error)throw batchItemsQuery.error;

  const moduleReleases=(batchItemsQuery.data??[]).flatMap(row=>{
    const batch=relationOne(row.batch as
      | {class_id:string;module_id:string;status:string}
      | Array<{class_id:string;module_id:string;status:string}>
      | null);
    return batch?[{activity_id:row.activity_id,class_id:batch.class_id,module_id:batch.module_id}]:[];
  });

  const activityIds=[...new Set(moduleReleases.map(release=>release.activity_id))];
  if(!activityIds.length)return emptyLearningData(activeEnrollments,moduleReleases,modules,moduleTotals);

  const activitiesQuery=await client.from("activities")
    .select("id,title,instructions,due_at,module_id")
    .in("id",activityIds).eq("active",true).order("position");
  if(activitiesQuery.error)throw activitiesQuery.error;
  const eligibleActivities=(activitiesQuery.data??[]) as StudentLearningActivity[];
  const eligibleActivityIds=eligibleActivities.map(activity=>activity.id);
  if(!eligibleActivityIds.length)return emptyLearningData(activeEnrollments,moduleReleases,modules,moduleTotals);

  const releaseKeys=new Set(moduleReleases.map(release=>release.activity_id+":"+release.class_id));
  const eligibleEnrollments=activeEnrollments.filter(enrollment=>
    eligibleActivityIds.some(activityId=>releaseKeys.has(activityId+":"+enrollment.class_id)),
  );
  const enrollmentIds=eligibleEnrollments.map(enrollment=>enrollment.id);
  if(!enrollmentIds.length)return emptyLearningData(activeEnrollments,moduleReleases,modules,moduleTotals);

  const [itemsQuery,responsesQuery]=await Promise.all([
    client.from("activity_items").select("id,activity_id,prompt,context,position,answer_type,answer_options")
      .in("activity_id",eligibleActivityIds).order("position"),
    client.from("student_responses")
      .select("id,enrollment_id,activity_id,response_text,attempt_number,submitted_at")
      .in("activity_id",eligibleActivityIds).in("enrollment_id",enrollmentIds).order("submitted_at"),
  ]);
  if(itemsQuery.error)throw itemsQuery.error;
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
  const evaluationIds=evaluationRows.map(evaluation=>evaluation.id);
  const itemFeedbackQuery=evaluationIds.length
    ? await client.from("activity_evaluation_item_feedback")
      .select("evaluation_attempt_id,activity_item_id,result,feedback")
      .in("evaluation_attempt_id",evaluationIds)
    : {data:[],error:null};
  if(itemFeedbackQuery.error)throw itemFeedbackQuery.error;
  const itemFeedbackByEvaluation=new Map<string,StudentLearningItemFeedback[]>();
  for(const row of itemFeedbackQuery.data??[]){
    const current=itemFeedbackByEvaluation.get(row.evaluation_attempt_id)??[];
    current.push({
      activity_item_id:row.activity_item_id,
      result:row.result as "correct"|"needs_revision",
      feedback:row.feedback??"",
    });
    itemFeedbackByEvaluation.set(row.evaluation_attempt_id,current);
  }

  return {
    enrollments:activeEnrollments,
    modules,
    moduleTotals,
    activities:eligibleActivities,
    items:(itemsQuery.data??[]) as StudentLearningItem[],
    responses:responseRows,
    evaluations:evaluationRows.map(evaluation=>({
      ...evaluation,
      item_feedback:itemFeedbackByEvaluation.get(evaluation.id)??[],
    })) as StudentLearningEvaluation[],
    moduleReleases,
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
  const start = new Date(month.getFullYear(), month.getMonth(), 1);
  const end = new Date(month.getFullYear(), month.getMonth() + 1, 1);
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
      class_name: relatedClass?.name ?? "Sua turma",
    };
  });
}

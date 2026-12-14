import { supabase } from "../../lib/supabase";

export type Related<T> = T | T[] | null;
export type ActivityAnswerType = "written" | "fill_blank" | "multiple_choice" | "matching";
export type ActivityAnswerOptions = { choices?: string[]; left_items?: string[]; right_items?: string[] };
export type ActivityItem = {
  id: string; activity_id: string; prompt: string; context: string | null; position: number;
  answer_type: ActivityAnswerType; answer_options: ActivityAnswerOptions;
  answer_key: Related<{ expected_answer: string; notes: string | null }>;
};
export type ActivityDetail = { title: string; instructions: string; activity_items: ActivityItem[] };
export type ActivityItemEvaluationFeedback = {
  activity_item_id: string; result: "correct" | "needs_revision"; feedback: string;
};
export type EvaluationAttempt = {
  id: string; evaluator: string; published_at: string | null; result: string; feedback: string; created_at: string;
  item_feedback: ActivityItemEvaluationFeedback[];
};
export type ActivityResponseRow = {
  id: string; activity_id: string; enrollment_id: string; response_text: string;
  attempt_number: number; submitted_at: string;
  activity: Related<ActivityDetail>; enrollment: Related<{ student_id: string }>;
  evaluation_attempts: EvaluationAttempt[] | null;
};
export type CourseRow = { id: string; name: string; archived_at: string | null };
export type ModuleRow = { id: string; title: string; position: number; course_id: string; archived_at: string | null };
export type ClassModuleRow = { class_id: string; module_id: string; position: number };
export type ActivityRow = { id: string; title: string; module_id: string; active: boolean };
export type ActivityBatchRow = {
  id: string; class_id: string; module_id: string; batch_number: number;
  status: "draft" | "released"; released_at: string | null;
};
export type ActivityBatchItemRow = { batch_id: string; activity_id: string; position: number };
export type ActivityBuilderData = {
  classes: { id: string; name: string; status: string }[]; courses: CourseRow[]; modules: ModuleRow[];
  classModules: ClassModuleRow[]; activities: ActivityRow[];
  batches: ActivityBatchRow[]; batchItems: ActivityBatchItemRow[];
};
export type ActivityResponsesData = {
  responses: ActivityResponseRow[]; students: { id: string; full_name: string }[];
};
export type ActivityQuestionInput = {
  prompt: string; context?: string | null; answer_type?: ActivityAnswerType;
  answer_options?: ActivityAnswerOptions; expected_answer: string | null;
  notes?: string | null; alternate_answers?: string[];
};
export type ReleasedActivityBatchSummary = { batch_number?: number; activity_count?: number };

function requireSupabase() {
  if (!supabase) throw new Error("Supabase não configurado.");
  return supabase;
}

export async function getActivityBuilderData(): Promise<ActivityBuilderData> {
  const client = requireSupabase();
  const [classes, courses, modules, activities, batches, classModules, batchItems] = await Promise.all([
    client.from("classes").select("id,name,status").order("name"),
    client.from("courses").select("id,name,archived_at").order("name"),
    client.from("modules").select("id,title,position,course_id,archived_at").order("course_id").order("position"),
    client.from("activities").select("id,title,module_id,active").order("position"),
    client.from("activity_release_batches").select("id,class_id,module_id,batch_number,status,released_at").order("batch_number"),
    client.from("class_modules").select("class_id,module_id,position").order("position"),
    client.from("activity_release_batch_items").select("batch_id,activity_id,position").order("position"),
  ]);
  for (const query of [classes, courses, modules, activities, batches, classModules, batchItems]) {
    if (query.error) throw query.error;
  }
  return {
    classes: (classes.data ?? []) as ActivityBuilderData["classes"],
    courses: (courses.data ?? []) as CourseRow[],
    modules: (modules.data ?? []) as ModuleRow[],
    activities: (activities.data ?? []) as ActivityRow[],
    batches: (batches.data ?? []) as ActivityBatchRow[],
    classModules: (classModules.data ?? []) as ClassModuleRow[],
    batchItems: (batchItems.data ?? []) as ActivityBatchItemRow[],
  };
}

export async function getActivityResponsesData(): Promise<ActivityResponsesData> {
  const client = requireSupabase();
  const responseQuery = await client.from("student_responses")
    .select("id,activity_id,enrollment_id,response_text,attempt_number,submitted_at")
    .order("submitted_at", { ascending: false }).limit(150);
  if (responseQuery.error) throw responseQuery.error;
  const base = responseQuery.data ?? [];
  if (!base.length) return { responses: [], students: [] };

  const responseIds = [...new Set(base.map((row) => row.id))];
  const activityIds = [...new Set(base.map((row) => row.activity_id))];
  const enrollmentIds = [...new Set(base.map((row) => row.enrollment_id))];
  const [activitiesQuery, enrollmentsQuery, evaluationsQuery, itemsQuery] = await Promise.all([
    client.from("activities").select("id,title,instructions").in("id", activityIds),
    client.from("enrollments").select("id,student_id").in("id", enrollmentIds),
    client.from("evaluation_attempts")
      .select("id,response_id,evaluator,published_at,result,feedback,created_at")
      .in("response_id", responseIds).order("created_at", { ascending: false }),
    client.from("activity_items").select("id,activity_id,prompt,context,position,answer_type,answer_options")
      .in("activity_id", activityIds).order("position"),
  ]);
  for (const query of [activitiesQuery, enrollmentsQuery, evaluationsQuery, itemsQuery]) {
    if (query.error) throw query.error;
  }

  const evaluationRows = evaluationsQuery.data ?? [];
  const evaluationIds = evaluationRows.map((evaluation) => evaluation.id);
  const itemFeedbackQuery = evaluationIds.length
    ? await client.from("activity_evaluation_item_feedback")
      .select("evaluation_attempt_id,activity_item_id,result,feedback")
      .in("evaluation_attempt_id", evaluationIds)
    : { data: [], error: null };
  if (itemFeedbackQuery.error) throw itemFeedbackQuery.error;
  const itemFeedbackByEvaluation = new Map<string, ActivityItemEvaluationFeedback[]>();
  for (const item of itemFeedbackQuery.data ?? []) {
    const rows = itemFeedbackByEvaluation.get(item.evaluation_attempt_id) ?? [];
    rows.push({
      activity_item_id: item.activity_item_id,
      result: item.result as "correct" | "needs_revision",
      feedback: item.feedback ?? "",
    });
    itemFeedbackByEvaluation.set(item.evaluation_attempt_id, rows);
  }

  const itemRows = itemsQuery.data ?? [];
  const itemIds = itemRows.map((item) => item.id);
  const keysQuery = itemIds.length
    ? await client.from("activity_item_keys").select("activity_item_id,expected_answer,notes,alternate_answers").in("activity_item_id", itemIds)
    : { data: [], error: null };
  if (keysQuery.error) throw keysQuery.error;

  const keyByItem = new Map((keysQuery.data ?? []).map((key) => [
    key.activity_item_id, { expected_answer: key.expected_answer, notes: key.notes },
  ]));
  const itemsByActivity = new Map<string, ActivityItem[]>();
  for (const item of itemRows) {
    const items = itemsByActivity.get(item.activity_id) ?? [];
    items.push({ ...item, answer_key: keyByItem.get(item.id) ?? null } as ActivityItem);
    itemsByActivity.set(item.activity_id, items);
  }
  const activityById = new Map((activitiesQuery.data ?? []).map((activity) => [
    activity.id, { ...activity, activity_items: itemsByActivity.get(activity.id) ?? [] } as ActivityDetail,
  ]));
  const enrollmentById = new Map((enrollmentsQuery.data ?? []).map((row) => [
    row.id, { student_id: row.student_id },
  ]));
  const evaluationsByResponse = new Map<string, EvaluationAttempt[]>();
  for (const evaluation of evaluationRows) {
    const attempts = evaluationsByResponse.get(evaluation.response_id) ?? [];
    attempts.push({
      ...evaluation,
      item_feedback: itemFeedbackByEvaluation.get(evaluation.id) ?? [],
    } as EvaluationAttempt);
    evaluationsByResponse.set(evaluation.response_id, attempts);
  }
  const responses = base.map((row) => ({
    ...row,
    activity: activityById.get(row.activity_id) ?? null,
    enrollment: enrollmentById.get(row.enrollment_id) ?? null,
    evaluation_attempts: evaluationsByResponse.get(row.id) ?? [],
  })) as ActivityResponseRow[];

  const studentIds = [...new Set((enrollmentsQuery.data ?? []).map((row) => row.student_id))];
  const profilesQuery = studentIds.length
    ? await client.from("profiles").select("id,full_name").in("id", studentIds)
    : { data: [], error: null };
  if (profilesQuery.error) throw profilesQuery.error;
  return { responses, students: (profilesQuery.data ?? []) as ActivityResponsesData["students"] };
}

export async function createActivityCourse(name: string): Promise<CourseRow> {
  const { data, error } = await requireSupabase().from("courses")
    .insert({ name }).select("id,name,archived_at").single();
  if (error) throw error;
  return data as CourseRow;
}
export async function updateActivityCourse(courseId: string, name: string): Promise<void> {
  const { error } = await requireSupabase().from("courses").update({ name }).eq("id", courseId);
  if (error) throw error;
}
export async function archiveActivityCourse(courseId: string): Promise<void> {
  const { error } = await requireSupabase().rpc("archive_course", { p_course_id: courseId });
  if (error) throw error;
}
export async function restoreActivityCourse(courseId: string): Promise<void> {
  const { error } = await requireSupabase().rpc("restore_course", { p_course_id: courseId });
  if (error) throw error;
}
export async function updateActivityModule(moduleId: string, title: string): Promise<void> {
  const { error } = await requireSupabase().from("modules")
    .update({ title }).eq("id", moduleId).is("archived_at", null);
  if (error) throw error;
}
export async function archiveActivityModule(moduleId: string, archivedAt: string): Promise<void> {
  const { error } = await requireSupabase().from("modules")
    .update({ archived_at: archivedAt }).eq("id", moduleId).is("archived_at", null);
  if (error) throw error;
}
export async function restoreActivityModule(moduleId: string): Promise<void> {
  const { error } = await requireSupabase().from("modules").update({ archived_at: null }).eq("id", moduleId);
  if (error) throw error;
}
export async function createActivityModule(
  courseId: string, title: string, position: number,
): Promise<{ id: string; title: string; position: number; course_id: string }> {
  const { data, error } = await requireSupabase().from("modules")
    .insert({ course_id: courseId, title, position }).select("id,title,position,course_id").single();
  if (error) throw error;
  return data as { id: string; title: string; position: number; course_id: string };
}
export async function createModuleActivity(input: {
  moduleId: string; title: string; instructions: string;
  dueAt: string | null; questions: ActivityQuestionInput[];
}): Promise<string> {
  const { data, error } = await requireSupabase().rpc("create_module_activity_with_questions", {
    p_module_id: input.moduleId, p_title: input.title, p_instructions: input.instructions,
    p_due_at: input.dueAt, p_questions: input.questions,
  });
  if (error) throw error;
  if (typeof data !== "string" || !data) throw new Error("Não foi possível identificar a nova atividade.");
  return data;
}

export type ModuleActivityEditorQuestion = {
  id: string;
  prompt: string;
  context: string;
  answer_type: ActivityAnswerType;
  answer_options: ActivityAnswerOptions;
  expected_answer: string;
  notes: string;
  alternate_answers: string[];
};
export type ModuleActivityEditorData = {
  id: string;
  module_id: string;
  title: string;
  instructions: string;
  due_at: string | null;
  questions: ModuleActivityEditorQuestion[];
};

export async function getModuleActivityForEditing(activityId: string): Promise<ModuleActivityEditorData> {
  const client = requireSupabase();
  const [activityQuery, itemsQuery] = await Promise.all([
    client.from("activities").select("id,module_id,title,instructions,due_at").eq("id", activityId).single(),
    client.from("activity_items").select("id,prompt,context,answer_type,answer_options,position").eq("activity_id", activityId).order("position"),
  ]);
  if (activityQuery.error) throw activityQuery.error;
  if (itemsQuery.error) throw itemsQuery.error;
  const items = itemsQuery.data ?? [];
  const itemIds = items.map((item) => item.id);
  const keysQuery = itemIds.length
    ? await client.from("activity_item_keys")
      .select("activity_item_id,expected_answer,notes,alternate_answers").in("activity_item_id", itemIds)
    : { data: [], error: null };
  if (keysQuery.error) throw keysQuery.error;
  const keys = new Map((keysQuery.data ?? []).map((key) => [
    key.activity_item_id,
    { expected_answer: key.expected_answer, notes: key.notes ?? "", alternate_answers: key.alternate_answers },
  ]));
  return {
    ...(activityQuery.data as Omit<ModuleActivityEditorData, "questions">),
    questions: items.map((item) => ({
      id: item.id,
      prompt: item.prompt,
      context: item.context ?? "",
      answer_type: (item.answer_type ?? "written") as ActivityAnswerType,
      answer_options: (item.answer_options ?? {}) as ActivityAnswerOptions,
      expected_answer: keys.get(item.id)?.expected_answer ?? "",
      notes: keys.get(item.id)?.notes ?? "",
      alternate_answers: Array.isArray(keys.get(item.id)?.alternate_answers) ? keys.get(item.id)!.alternate_answers.map(String) : [],
    })),
  };
}

export async function updateModuleActivityWithQuestions(input: {
  activityId: string;
  title: string;
  instructions: string;
  dueAt: string | null;
  questions: { prompt: string; context?: string | null; answer_type?: ActivityAnswerType; answer_options?: ActivityAnswerOptions; expected_answer: string | null; notes?: string | null; alternate_answers?: string[] }[];
}): Promise<void> {
  const { error } = await requireSupabase().rpc("update_module_activity_with_questions", {
    p_activity_id: input.activityId,
    p_title: input.title,
    p_instructions: input.instructions,
    p_due_at: input.dueAt,
    p_questions: input.questions,
  });
  if (error) throw error;
}

export async function publishModuleActivitiesToClass(
  classId: string,
  moduleId: string,
  activityIds: string[],
): Promise<ReleasedActivityBatchSummary | null> {
  const { data, error } = await requireSupabase().rpc("publish_module_activities_to_class", {
    p_class_id: classId,
    p_module_id: moduleId,
    p_activity_ids: activityIds,
  });
  if (error) throw error;
  return data as ReleasedActivityBatchSummary | null;
}
export async function createActivityBatch(
  classId: string, moduleId: string, activityIds: string[],
): Promise<void> {
  const { error } = await requireSupabase().rpc("create_module_activity_batch", {
    p_class_id: classId, p_module_id: moduleId, p_activity_ids: activityIds,
  });
  if (error) throw error;
}
export async function releaseActivityBatch(batchId: string): Promise<ReleasedActivityBatchSummary | null> {
  const { data, error } = await requireSupabase().rpc("release_activity_batch", { p_batch_id: batchId });
  if (error) throw error;
  return data as ReleasedActivityBatchSummary | null;
}
export async function publishTeacherEvaluation(
  responseId: string,
  feedback: string,
  itemFeedback: ActivityItemEvaluationFeedback[],
): Promise<string> {
  const { data, error } = await requireSupabase().rpc("publish_teacher_evaluation", {
    p_response_id: responseId,
    p_feedback: feedback.trim() || null,
    p_item_feedback: itemFeedback,
  });
  if (error) throw error;
  if (typeof data !== "string" || !data) throw new Error("Não foi possível identificar a correção publicada.");
  return data;
}

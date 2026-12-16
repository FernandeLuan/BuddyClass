export type TeacherEvaluationState = {
  evaluator: string;
  published_at?: string | null;
};

export function hasPublishedTeacherEvaluation(
  evaluations: readonly TeacherEvaluationState[] | null | undefined,
): boolean {
  return Boolean(evaluations?.some(
    (evaluation) => evaluation.evaluator === "teacher" && Boolean(evaluation.published_at),
  ));
}

export type Relation<T> = T | T[] | null | undefined;

export function relationOne<T>(value: Relation<T>): T | undefined {
  return Array.isArray(value) ? value[0] : value ?? undefined;
}

export function parseAnswerMap(value: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(value);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Older submissions may contain plain text instead of JSON.
  }
  return {};
}

export function formatAnswerValue(value: unknown): string {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return Object.entries(value as Record<string, unknown>)
      .map(([left, right]) => left + " → " + String(right ?? ""))
      .join(" · ");
  }
  return String(value ?? "");
}

export function formatModuleNumber(position: number): string {
  return String(position).padStart(2, "0");
}

export function enrollmentStatusLabel(status: string): string {
  if (status === "active") return "Ativo";
  if (status === "completed") return "Concluído";
  if (status === "withdrawn") return "Desistente";
  return "Inativo";
}

export type StudentDirectoryFilter<T> = {
  rows: T[];
  search: string;
  status: "all" | string;
  getName: (row: T) => string;
  getStatus: (row: T) => string;
};

export function filterStudentDirectory<T>({
  rows,
  search,
  status,
  getName,
  getStatus,
}: StudentDirectoryFilter<T>): T[] {
  const term = search.trim().toLocaleLowerCase("pt-BR");
  return rows.filter((row) => {
    const matchesStatus = status === "all" || getStatus(row) === status;
    const matchesSearch = !term || getName(row).toLocaleLowerCase("pt-BR").includes(term);
    return matchesStatus && matchesSearch;
  });
}


export type ItemEvaluationResult = "correct" | "needs_revision";

export function toggleEvaluationResult(
  current: Record<string, ItemEvaluationResult>,
  itemId: string,
  result: ItemEvaluationResult,
): Record<string, ItemEvaluationResult> {
  const next = { ...current };
  if (next[itemId] === result) {
    delete next[itemId];
  } else {
    next[itemId] = result;
  }
  return next;
}

export function answerValuesMatch(expected: unknown, actual: unknown): boolean {
  const normalize = (value: unknown) => String(value ?? "").trim().toLocaleLowerCase("pt-BR");
  const expectedValue = normalize(expected);
  return expectedValue.length > 0 && expectedValue === normalize(actual);
}

export type ActivitySubmissionEvaluation = {
  evaluator: string;
  published_at?: string | null;
  result?: string | null;
  created_at?: string | null;
};

export type ActivitySubmissionRow = {
  activity_id: string;
  enrollment_id: string;
  attempt_number: number;
  submitted_at: string;
  evaluation_attempts?: readonly ActivitySubmissionEvaluation[] | null;
};

export type ActivitySubmissionWorkflowState = "pending" | "sent" | "completed";

/** Keep only the latest attempt for each student enrollment and activity. */
export function getLatestActivitySubmissions<T extends ActivitySubmissionRow>(rows: readonly T[]): T[] {
  const latest = new Map<string, T>();
  for (const row of rows) {
    const key = row.enrollment_id + ":" + row.activity_id;
    const previous = latest.get(key);
    if (!previous
      || row.attempt_number > previous.attempt_number
      || (row.attempt_number === previous.attempt_number
        && Date.parse(row.submitted_at) > Date.parse(previous.submitted_at))) {
      latest.set(key, row);
    }
  }
  return [...latest.values()].sort(
    (a, b) => Date.parse(b.submitted_at) - Date.parse(a.submitted_at),
  );
}

/** Maps the latest submission to the teacher's next action or final state. */
export function getActivitySubmissionWorkflowState(
  row: ActivitySubmissionRow,
): ActivitySubmissionWorkflowState {
  const published = (row.evaluation_attempts ?? [])
    .filter((evaluation) => evaluation.evaluator === "teacher" && Boolean(evaluation.published_at))
    .sort((a, b) =>
      Date.parse(b.published_at ?? b.created_at ?? "") - Date.parse(a.published_at ?? a.created_at ?? ""),
    )[0];
  if (!published) return "pending";
  return published.result === "needs_revision" ? "sent" : "completed";
}


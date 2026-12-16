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

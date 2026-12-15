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


/** Normalizes module completion counts for the student progress indicator. */
export function calculateModuleProgress(total:number,completed:number):{total:number;completed:number;percentage:number}{
  const safeTotal=Number.isFinite(total)?Math.max(0,Math.floor(total)):0;
  const safeCompleted=Number.isFinite(completed)?Math.max(0,Math.floor(completed)):0;
  const normalizedCompleted=Math.min(safeTotal,safeCompleted);
  return {total:safeTotal,completed:normalizedCompleted,percentage:safeTotal?Math.round(normalizedCompleted/safeTotal*100):0};
}
